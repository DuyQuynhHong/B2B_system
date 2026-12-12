# iKiot AI Service

Dịch vụ Python nằm trong thư mục `ai-service/` của `B2B_system`. FastAPI nhận yêu cầu chat qua gateway, dùng token hiện tại để xác minh phiên bằng `GET /auth/me`, rồi gọi API NestJS theo đúng phạm vi của phiên. Dịch vụ không đọc database nghiệp vụ; nó chỉ kết nối SQL tới PostgreSQL/pgvector riêng của AI. Backend NestJS không cần thay đổi.

## Kiến trúc

Mỗi câu hỏi đi qua các bước theo thứ tự, dừng ở bước đầu tiên trả lời được:

| Bước | Thành phần | Khi nào dùng |
| --- | --- | --- |
| 1 | `operations.action_command` | Lệnh ghi như "Phân công giao lại đơn ORD_123" (chỉ khi `ENABLE_DELIVERY_ACTIONS=true`) |
| 2 | `knowledge.Knowledge` | Câu hỏi hướng dẫn ("cách", "làm sao", "ở đâu"…) |
| 3 | `operations.business_answer` | Mẫu câu số liệu đã kiểm thử: doanh thu, lãi gộp, tồn kho, tồn một sản phẩm, dự báo hàng sắp hết, số đơn, việc cần xử lý… |
| 4 | `tools.Planner` | LLM chọn **một** công cụ và điền tham số có kiểu (`ENABLE_LLM_PLANNER=true`) |
| 5 | Agent NestJS cũ | Phân tích chỉ NestJS có (phủ ca, công nợ, tra chứng từ…) khi `LEGACY_READ_FALLBACK=true` |
| 6 | Tra hướng dẫn | Lần thử cuối cho câu chưa có công cụ phù hợp |

Nguyên tắc an toàn:

- **LLM không bao giờ viết số liệu.** Planner chỉ chọn công cụ và tham số. Code gọi API iKiot, kiểm tra quyền (`Actor.require`) và định dạng câu trả lời. Công cụ và chỉ số đưa cho LLM đã được lọc theo quyền của phiên; công cụ ngoài danh sách bị bỏ qua.
- **LLM không thấy dữ liệu doanh nghiệp.** Chỉ câu hỏi (đã che email và số điện thoại), ngày hôm nay và chỉ số/kỳ của câu trước được gửi đi. Tên chi nhánh do LLM chép từ câu hỏi và được đối chiếu với API trong code.
- **Câu trả lời hướng dẫn là trích nguyên văn.** LLM chỉ chọn câu từ các đoạn đã truy xuất; id câu không hợp lệ thì dùng nguyên đoạn. Không bật OpenAI vẫn trả lời được bằng tìm kiếm từ khóa.
- **Câu trả lời kiểm chứng được.** Câu hướng dẫn có số nguồn `[n]` ở cuối câu và trường `references`; mỗi câu trả lời có trường `activity` liệt kê các bước trợ lý đã làm (khung chat hiện dạng thu gọn). Agent tự kiểm tra bản nháp còn thiếu ý nào trước khi trả lời (`AGENT_SELF_CHECK`).
- **Bộ nhớ đệm câu hướng dẫn.** Câu hỏi hướng dẫn lặp lại được trả lời lại từ bảng `assistant_answer_cache`, khóa theo doanh nghiệp, quyền, phiên bản kho tài liệu, chế độ trả lời và câu hỏi; không bao giờ lưu câu số liệu. 👎 xóa câu đó khỏi bộ nhớ đệm.
- Giới hạn `LLM_REQUESTS_PER_MINUTE` theo doanh nghiệp. Lỗi hoặc hết hạn mức OpenAI đều quay về nhánh không dùng LLM.

## Kho tài liệu

Hướng dẫn nằm ở `knowledge/docs/**.md`, mỗi file một tác vụ có front matter (`id`, `href`, `permissions`, `aliases`, `status`). Xem [knowledge/docs/README.md](knowledge/docs/README.md). Mỗi heading `##` là một đoạn tìm kiếm.

Khi khởi động, dịch vụ đồng bộ các đoạn vào bảng `knowledge_chunks` (chỉ ghi đoạn thay đổi, khóa advisory để nhiều bản chạy song song an toàn). Tìm kiếm kết hợp full text PostgreSQL trên văn bản không dấu và cosine pgvector (khi bật embedding), lọc quyền ngay trong SQL bằng `permissions <@ quyền_của_phiên`, rồi trộn hai danh sách bằng reciprocal rank fusion. Embedding được tạo nền sau khi khởi động; trong lúc chờ, tìm kiếm từ khóa vẫn chạy.

```sh
python -m agent.corpus check --repo ..   # kiểm tra front matter, quyền và route frontend
python -m agent.corpus stats             # số bài, số đoạn, các bài còn nháp
python -m agent.corpus gaps --repo ..    # màn hình frontend chưa có bài hướng dẫn
python -m agent.admin index              # đồng bộ và tạo embedding còn thiếu (CI/deploy)
```

38 bài đã được duyệt (`approved`). Ba bài viết ngày 12/12/2026 (`settings/account-security.md`, `settings/subscription-billing.md`, `reports/dashboard-overview.md`) đang `draft`. Bài mới viết để `draft` cho tới khi duyệt; production override đặt `KNOWLEDGE_INCLUDE_DRAFTS=false` nên chỉ dùng bài đã duyệt. Sau khi sửa bài, cập nhật mã băm: `python -m agent.corpus hash > qa/approved-corpus.sha256`.

## Cấu hình nâng cao

| Biến | Mặc định | Lựa chọn |
| --- | --- | --- |
| `AGENT_MODE` | `single` | `single`: planner gọi một công cụ. `multi`: vòng lặp tối đa `AGENT_MAX_STEPS` công cụ rồi tổng hợp; mọi con số trong câu tổng hợp phải có trong kết quả công cụ, nếu không thì trả nguyên kết quả công cụ |
| `ANSWER_MODE` | `extractive` | `extractive`: LLM chọn câu có sẵn. `abstractive`: LLM viết câu có trích dẫn, mỗi câu được kiểm tra lại với nguồn; dưới 50% câu được xác nhận thì quay về extractive. `section`: không dùng LLM |
| `RETRIEVAL_REWRITE` | `rules` | `none`, `rules` (mở rộng viết tắt), `llm` (viết lại câu hỏi độc lập, dùng lịch sử hội thoại) |
| `RETRIEVAL_MULTI_QUERY`, `RETRIEVAL_HYDE` | `false` | Tìm thêm bằng 2 cách diễn đạt khác, và bằng câu trả lời giả định (HyDE) |
| `RETRIEVAL_RERANK` | `none` | `llm` hoặc `local` (cross-encoder, đặt `LOCAL_RERANK_MODEL`) |
| `RETRIEVAL_STRATEGY` | `heading` | `heading`, `fixed` (cửa sổ 60 từ), `parent` (tìm theo bước, trả về cả mục). `KNOWLEDGE_STRATEGIES` liệt kê các cách chia được đồng bộ |
| `RETRIEVAL_SEGMENTATION` | `true` | Tách từ ghép tiếng Việt theo từ điển miền rút từ tài liệu |
| `RETRIEVAL_DIACRITICS` | `true` | Câu gõ không dấu được khôi phục dấu (mô hình bigram đếm từ kho hướng dẫn) trước khi tạo embedding; tìm từ khóa không bị ảnh hưởng |
| `EMBEDDINGS_PROVIDER` | `openai` | `local` với `LOCAL_EMBEDDINGS_MODEL` (ví dụ `BAAI/bge-m3`, cần `requirements-local.txt`). `EMBEDDINGS_COMPARE` thêm model để so sánh |
| `CONVERSATION_MEMORY` | `true` | Lưu 12 lượt gần nhất theo `conversationId` của khung chat, chỉ chủ hội thoại đọc được |
| `AGENT_SELF_CHECK` | `true` | Trong chế độ `multi`, kiểm tra bản nháp đã trả lời đủ các ý của câu hỏi chưa; thiếu thì cho Agent gọi thêm một công cụ (tốn thêm một lượt gọi LLM) |
| `ANSWER_CACHE_DAYS` | `7` | Số ngày giữ câu trả lời hướng dẫn trong bộ nhớ đệm; `0` để tắt |
| `LOW_STOCK_THRESHOLD` | `10` | Mốc “sắp hết”: một mặt hàng tại một kho sắp hết khi tồn khả dụng (tồn trừ phần đang giữ cho đơn) lớn hơn 0 và nhỏ hơn mốc này; bằng hoặc dưới 0 là đã hết |

Kiến trúc chi tiết và phương pháp đánh giá: [docs/kien-truc-va-danh-gia.md](docs/kien-truc-va-danh-gia.md).

## Đánh giá

```sh
python -m agent.evaluation retrieval   # hit@k, MRR, nDCG@5, từ chối đúng, độ trễ, chi phí theo cấu hình
python -m agent.evaluation all --out report.md --json report.json
python -m agent.evaluation answer --only extractive,extractive_restored   # chỉ chạy vài cấu hình trả lời
python -m agent.evaluation retrieval --written-only --require keyword_dictionary.hit@3=0.92   # ngưỡng hồi quy, thoát mã 1 nếu tụt
```

Báo cáo có thêm độ chính xác khôi phục dấu: bỏ dấu các câu có dấu trong bộ đánh giá rồi khôi phục, đếm số từ đúng (không cần OpenAI).

CI (`.github/workflows/ai-service.yml`) chạy mỗi lần push và pull request, không cần OpenAI: kiểm tra kho tài liệu với quyền backend và route frontend, unit test và test PostgreSQL/pgvector, rồi đánh giá tìm kiếm từ khóa với ngưỡng tối thiểu (hit@3 ≥ 0,92, MRR ≥ 0,90, từ chối đúng = 1,0, khôi phục dấu ≥ 0,95 số từ). Khi sửa tài liệu hay code tìm kiếm làm điểm tụt, CI báo đỏ và đính kèm báo cáo.

Trên Windows: chạy `scripts/local-test.cmd` một lần, sau đó bấm đúp `scripts/eval-local.cmd`; báo cáo nằm ở `.local-run/eval-report.md`. Bộ câu hỏi: `knowledge/eval/guides.jsonl` (142 câu, gán bài đúng, chia theo kiểu: thường, không dấu, viết tắt, diễn đạt khác, sai chính tả, hỏi nối tiếp, ngoài phạm vi).

## Đo lường

Mọi câu hỏi được ghi vào `assistant_interactions`: bước xử lý, công cụ, trạng thái, mã lỗi, độ trễ, nguồn và câu hỏi đã che thông tin liên hệ. Câu trả lời có `interactionId`; khung chat gửi đánh giá 👍/👎 qua `POST /api/v1/management-assistant/feedback`. Bản ghi cũ hơn `INTERACTION_RETENTION_DAYS` (mặc định 90) bị xóa khi khởi động.

```sh
python -m agent.admin report --days 30   # tỉ lệ trả lời, p95, đánh giá và câu chưa trả lời được
```

Danh sách câu chưa trả lời được và câu bị 👎 là đầu vào để viết thêm hướng dẫn hoặc thêm công cụ.

### Đưa câu hỏi thật vào bộ đánh giá

```sh
python -m agent.admin mine --days 14   # xuất câu bị 👎, chưa trả lời được và câu được 👍 ra knowledge/eval/candidates.jsonl
# sửa từng dòng: "gold" = id bài đúng ([] nếu trợ lý phải từ chối), "reviewed": true; xóa dòng không dùng
python -m agent.admin promote          # chuyển dòng đã duyệt sang knowledge/eval/real.jsonl, kiểm tra id bài tồn tại
```

`candidates.jsonl` chứa câu hỏi thật (đã che số điện thoại, email; không có id doanh nghiệp hay người dùng) nên không commit; `real.jsonl` đã duyệt thì commit. Bộ đánh giá tự đọc `real.jsonl` và báo riêng kiểu câu `real`. Câu chưa có bài phù hợp là dấu hiệu thiếu hướng dẫn: viết bài trước rồi mới gán nhãn.

## API

| API | Vai trò |
| --- | --- |
| `POST /api/v1/management-assistant/questions` | Hỏi đáp: hướng dẫn, số liệu, khởi tạo đề nghị giao lại |
| `POST /api/v1/management-assistant/feedback` | `interactionId`, `rating` (`up`/`down`), `comment` tùy chọn |
| `POST /api/v1/management-assistant/delivery-reassignments/preview` | Xem trước bằng `orderCode` và `assignedTo` |
| `POST /api/v1/management-assistant/delivery-reassignments/confirm` | Xác nhận bằng `id` của bản xem trước |

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `IKIOT_API_URL` | bắt buộc | API NestJS. Khi bật `LEGACY_READ_FALLBACK` phải trỏ thẳng NestJS, không qua gateway |
| `ENABLE_OPENAI_RAG` | `false` | Embedding và chọn câu trích dẫn (`EMBEDDINGS_MODEL`, `OPENAI_RESPONSE_MODEL`) |
| `ENABLE_LLM_PLANNER` | `false` | Planner gọi công cụ (`OPENAI_PLANNER_MODEL`, mặc định dùng `OPENAI_RESPONSE_MODEL`) |
| `LLM_REQUESTS_PER_MINUTE` | `120` | Hạn mức gọi OpenAI mỗi doanh nghiệp (một câu nhiều bước dùng 3–6 lần gọi); `0` là không giới hạn |
| `KNOWLEDGE_INCLUDE_DRAFTS` | `true` | Dùng cả bài `draft`. Production override đặt `false` |
| `ASSISTANT_ROLES` | `MANAGER` | Vai trò được dùng trợ lý, phân tách bằng dấu phẩy |
| `LEGACY_READ_FALLBACK` | `false` | Chuyển câu chưa có công cụ sang Agent NestJS |
| `ENABLE_DELIVERY_ACTIONS` | `false` | Phân công giao lại từ chat |
| `AI_VECTOR_BACKEND` | `pgvector` | `pgarray` cho PostgreSQL chưa cài pgvector |

Mở `ASSISTANT_ROLES` cho vai trò khác là an toàn về dữ liệu vì NestJS vẫn lọc theo token. Tuy vậy, các câu trả lời số liệu hiện ghi phạm vi "Toàn chuỗi" khi không nêu địa điểm, nên cần kiểm thử với từng vai trò trước khi mở.

## Chạy bằng Docker

Chạy từ thư mục `ai-service/`. Mặc định OpenAI và thao tác ghi đều tắt.

1. Tạo `.env` từ `.env.example`. Đặt `IKIOT_API_URL` và `AI_DB_PASSWORD` ngẫu nhiên.
2. `docker compose up -d --build --wait`, rồi kiểm tra `http://127.0.0.1:8400/health/ready`.

Production dùng [Compose ghi đè](deploy/compose.production.yml). Đặt `IKIOT_GATEWAY_NETWORK` theo mạng Docker của gateway; gateway truy cập FastAPI qua `ikiot-python-readonly:8000`. Thêm route `/feedback` cùng route `/questions` ([Caddy mẫu](deploy/caddy-snippet.example)).

```sh
docker compose -f compose.yml -f deploy/compose.production.yml up -d --build --wait
```

Khi bật `ENABLE_DELIVERY_ACTIONS`: bản xem trước chỉ nằm trong database AI, hạn 5 phút, gắn với doanh nghiệp, người dùng và token. API phân công NestJS chưa nhận phiên bản vận đơn mong đợi, nên một phân công thủ công xen giữa lúc kiểm tra và lúc ghi vẫn có thể xảy ra. Giữ tắt với dữ liệu thật cho tới khi có API kiểm tra phiên bản trong cùng giao dịch.

## Kiểm thử

### Chạy thử toàn bộ trên máy Windows

Bật Docker Desktop và NestJS (cổng 3002), rồi bấm đúp `scripts/local-test.cmd` (AI service chạy ở cổng 8410; đổi bằng biến `IKIOT_AI_PORT`). Nếu Docker Desktop treo, `scripts/fix-docker.cmd` khởi động lại Docker và WSL rồi chạy test. Script khởi động AI service, chờ tạo embedding, hỏi mật khẩu một tài khoản quản lý (không lưu lại) và chạy `qa/smoke.py` trong container: khoảng 20 câu gồm hướng dẫn, số liệu đối chiếu với NestJS, câu cần LLM chọn công cụ, câu chuyển sang Agent cũ và câu ngoài phạm vi. Báo cáo nằm ở `.local-run/smoke-report.txt` (Git bỏ qua thư mục này).

### Unit test và tích hợp

```sh
pip install -r requirements.txt pgserver   # pgserver chạy PostgreSQL + pgvector tạm cho test tích hợp
python -m unittest discover -s tests -t .
```

Test tích hợp dùng PostgreSQL thật: cài `pgserver`, hoặc đặt các biến `PG*` và `AI_TEST_DATABASE=1`. Không có cả hai thì test này được bỏ qua. Kiểm thử qua Chrome và chế độ OpenAI giới hạn xem [qa/README.md](qa/README.md).
