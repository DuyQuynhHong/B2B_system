# Trợ lý AI iKiot: kiến trúc, quyết định thiết kế và đánh giá

Tài liệu này mô tả AI service trong `ai-service/`: mục tiêu, kiến trúc, các quyết định thiết kế kèm lý do, và cách đánh giá có thể lặp lại. Số liệu ở mục 6 được tạo bằng `python -m agent.evaluation`.

## 1. Mục tiêu và ràng buộc

Trợ lý phục vụ quản lý chuỗi bán lẻ trên iKiot ở hai việc: hướng dẫn thao tác trên phần mềm, và tra cứu, phân tích số liệu kinh doanh bằng tiếng Việt tự nhiên. Vì đây là hệ thống B2B quản lý tiền và hàng, có ba ràng buộc cứng:

1. **Không bịa số liệu.** Mọi con số do code lấy từ API NestJS; mô hình ngôn ngữ không bao giờ tự viết số.
2. **Không vượt quyền.** Số liệu đi qua API bằng token của người hỏi nên NestJS lọc theo doanh nghiệp, chi nhánh và vai trò. Tài liệu được lọc theo quyền ngay trong câu SQL tìm kiếm.
3. **Không gửi dữ liệu kinh doanh cho bên thứ ba.** OpenAI chỉ nhận câu hỏi (đã che email, số điện thoại) và nội dung hướng dẫn công khai trong sản phẩm.

## 2. Kiến trúc

```
Khung chat (Next.js) ── gateway ──> AI service (FastAPI)
                                     │  1. Lệnh ghi (xem trước → xác nhận)
                                     │  2. Hỏi cách dùng ──> RAG trên kho hướng dẫn
                                     │  3. Mẫu câu số liệu đã kiểm thử (không dùng LLM)
                                     │  4. Agent: LLM chọn công cụ, code thực thi
                                     │  5. Phân tích chuyển cho Agent NestJS cũ
                                     │  6. Tra hướng dẫn lần cuối
                                     ├──> PostgreSQL + pgvector của AI (tài liệu, embedding, hội thoại, log)
                                     ├──> OpenAI (embedding, viết lại câu hỏi, rerank, chọn/viết câu, chọn công cụ)
                                     └──> NestJS API (token người dùng) ──> PostgreSQL nghiệp vụ
```

Thứ tự định tuyến ưu tiên đường rẻ và chắc chắn: mẫu câu cố định trả lời trong khoảng 30–500 ms và không tốn chi phí; chỉ câu diễn đạt tự do mới cần LLM.

## 3. RAG trên kho hướng dẫn

**Kho tài liệu.** 41 bài Markdown trong `knowledge/docs` (38 bài đã duyệt, 3 bài mới đang `draft`: cài đặt tài khoản và mật khẩu, gói dịch vụ, màn hình Tổng quan), mỗi bài một tác vụ, có front matter (`id`, `href`, `permissions`, `aliases`, `status`). Nội dung viết từ nhãn nút, trạng thái và thông báo lỗi trong code frontend, đối chiếu với quy tắc trong NestJS. `python -m agent.corpus check` kiểm tra quyền khai báo có trong backend và đường dẫn có trong frontend.

**Chia đoạn.** Ba chiến lược có thể so sánh: theo heading (130 đoạn), cửa sổ cố định 60 từ chồng 20 (139 đoạn), parent-child (273 đoạn nhỏ theo bước, trả về cả mục).

**Tách từ tiếng Việt.** Tiếng Việt viết cách theo âm tiết nên "phân quyền" và "phân công" cùng chứa "phân". Hệ thống rút 406 cụm từ miền từ tiêu đề, alias và tên nút in đậm, rồi ghép thành token liền ("phanquyen") khi lập chỉ mục và khi tìm. Cụm chỉ gồm hư từ ("hôm nay") bị bỏ.

**Viết lại câu hỏi.** Mức `rules` mở rộng viết tắt hay gặp (đh, ncc, sp, kh…). Mức `llm` tạo câu hỏi độc lập (giải quyết "còn cái đó thì sao" bằng lịch sử hội thoại), hai cách diễn đạt khác (multi-query) và một đoạn trả lời giả định (HyDE).

**Khôi phục dấu.** Embedding hiểu câu không dấu rất kém (tìm đúng 11% so với 91% với câu có dấu). Trước khi tạo embedding cho truy vấn, câu gõ không dấu được mở rộng viết tắt rồi khôi phục dấu bằng mô hình bigram đếm từ chính kho hướng dẫn cộng một danh sách ngắn từ hỏi thông dụng ("làm sao", "ở đâu", "thì sao"), giải mã Viterbi. Mỗi âm tiết chỉ được đổi thành dạng có dấu đã xuất hiện trong văn bản, nên không sinh từ lạ; từ chưa gặp giữ nguyên. Đo offline: bỏ dấu 97 câu có dấu trong bộ đánh giá rồi khôi phục, đúng 96,9% số từ và 85,6% số câu đúng hoàn toàn; lỗi còn lại chủ yếu ở câu ngoài phạm vi ("giá vàng" → "giá vãng"). Tìm theo từ khóa vẫn dùng văn bản không dấu nên không bị ảnh hưởng.

**Tìm kiếm kết hợp.** Full text PostgreSQL trên văn bản không dấu đã tách từ, cộng cosine pgvector cho từng model embedding (bảng `chunk_embeddings` cho phép nhiều model song song). Kết quả các truy vấn được trộn bằng reciprocal rank fusion. Một đoạn chỉ được coi là khớp nếu khớp cụm từ và đủ 60% từ khóa, hoặc có độ tương đồng vector ≥ 0,45, nhờ đó câu ngoài phạm vi bị từ chối.

**Rerank.** Tùy chọn LLM chấm mức liên quan 0–3 cho tối đa 12 ứng viên, hoặc cross-encoder chạy tại chỗ.

**Sinh câu trả lời.** Ba chế độ:
- *extractive*: LLM chỉ được trả về số thứ tự câu; code ghép nguyên văn. Không thể bịa nội dung.
- *abstractive có kiểm tra*: LLM viết câu tự nhiên, mỗi câu phải trích id nguồn. Code loại câu có con số không có trong nguồn, rồi một lượt LLM kiểm tra từng câu có được nguồn hỗ trợ không. Câu không được hỗ trợ bị bỏ; nếu dưới 50% câu đạt thì quay về extractive. Tỉ lệ câu đạt được ghi thành `faithfulness`.
- *section*: trả nguyên mục tài liệu, không dùng LLM (dự phòng khi OpenAI lỗi).

**Trích dẫn trong câu.** Mỗi câu trả lời hướng dẫn mang số nguồn ở cuối câu, ví dụ "…bấm Lưu. [1]", và trường `references` = `[{n, title, heading, href, quote}]`, mỗi mục tài liệu một số, đánh theo thứ tự xuất hiện. Extractive gắn số ở câu cuối của mỗi chuỗi câu lấy từ cùng một mục; abstractive gắn theo `cites` của từng câu đã qua kiểm tra; section gắn `[1]`. Trong chế độ Agent, LLM ghi id bằng chứng `[E3]` cuối câu; sau khi kiểm tra trích dẫn và con số, code đổi `[E#]` thành số mục `[n]`. Khung chat hiện `[n]` thành link nhỏ tới màn hình, rê chuột thấy câu gốc trong tài liệu.

**Bộ nhớ đệm câu trả lời.** Câu hỏi hướng dẫn đầu cuộc trò chuyện (không có lịch sử) được lưu vào bảng `assistant_answer_cache` sau khi trả lời được. Khóa là SHA-256 của doanh nghiệp, tập quyền của tài khoản, phiên bản kho tài liệu (băm các đoạn), chế độ trả lời và câu hỏi đã chuẩn hóa (bỏ hoa thường, khoảng trắng và dấu câu cuối, giữ dấu tiếng Việt). Sửa một bài, đổi vai trò hay đổi chế độ trả lời đều sinh khóa mới nên không bao giờ trả câu cũ. Câu hỏi số liệu không bao giờ được lưu vì dữ liệu kinh doanh thay đổi liên tục. Hạn lưu `ANSWER_CACHE_DAYS` (mặc định 7, `0` để tắt); 👎 một câu trả lời sẽ xóa nó khỏi bộ nhớ đệm.

## 4. Agent dùng công cụ

LLM nhận câu hỏi, ngày hiện tại, ba lượt hội thoại gần nhất và **chỉ những công cụ tài khoản có quyền dùng** (bộ giá trị `enum` của chỉ số cũng lọc theo quyền). Công cụ gồm: chỉ số (doanh thu, lãi gộp, số đơn, nhân viên, kho, chi nhánh, tồn, vận đơn thất bại), so sánh hai chi nhánh, sản phẩm bán chạy/chậm, giải thích biến động lãi gộp so với kỳ trước, dòng tiền, việc cần xử lý hôm nay, lịch giao ngày mai, tra tồn một sản phẩm, dự báo hàng sắp hết, tra hướng dẫn, và các phân tích chuyển cho NestJS (phủ ca, công nợ, tra chứng từ).

**Báo cáo xếp hạng và phân tích (`business_report`).** Tám loại báo cáo lấy từ chính các API của màn hình Báo cáo nên số khớp với màn hình: khách hàng mua nhiều nhất, doanh số theo nhân viên, doanh thu theo sản phẩm, đơn theo trạng thái (kèm tỉ lệ hủy), giá trị tồn kho (hiện tại hoặc tại một ngày), nhập hàng theo nhà cung cấp, tổng quan bán hàng (đơn, khách, doanh thu, giá trị trung bình mỗi đơn, lãi gộp nếu có quyền) và xếp hạng chi nhánh theo doanh thu thuần. Câu trả lời gồm bảng xếp hạng, tổng và một nhận xét tính bằng code (top N chiếm bao nhiêu phần trăm, tỉ lệ hủy, tỉ trọng chi nhánh). Kỳ quá dài khiến backend báo vượt 10.000 bản ghi thì được chia đôi và gộp theo khóa trước khi xếp hạng.

**Hàng hết, sắp hết và đề xuất nhập (`stock_alerts`).** Khả dụng = tồn − đang giữ cho đơn; hết khi khả dụng ≤ 0, sắp hết khi 0 < khả dụng < 10 (`LOW_STOCK_THRESHOLD`). Câu trả lời mở đầu bằng một câu tổng (bao nhiêu mặt hàng, ở mấy kho), rồi liệt kê từng mặt hàng kèm số còn lại, nhóm theo kho khi có nhiều kho. Đề xuất chỉ xuất hiện khi người hỏi hỏi cần nhập gì: nếu kho khác sau khi chuyển vẫn còn ít nhất 10 và không dưới mức đặt lại của chính nó thì gợi ý chuyển kho, nếu không thì gợi ý nhập đủ 10 hoặc gấp đôi mức đặt lại.

**Tra tồn một sản phẩm (`product_stock`).** "Sữa tươi còn bao nhiêu?", "tồn kho mì gói ở Kho Quận 1". Code tách tên sản phẩm khỏi câu hỏi, tìm bằng từ khóa của API tồn kho; vì bộ lọc của API phân biệt dấu, câu gõ không dấu được đối chiếu lại với danh sách sản phẩm sau khi bỏ dấu. Một sản phẩm thì trả tổng tồn khả dụng và từng kho; nhiều sản phẩm khớp thì liệt kê để hỏi lại đúng tên.

**Dự báo hàng sắp hết (`stock_forecast`).** "Hàng nào sẽ hết trong 7 ngày tới?". Code đọc các phiếu xuất bán (`SALE_OUT`) 28 ngày gần nhất, tính tốc độ bán mỗi ngày của từng dòng tồn, rồi so với tồn khả dụng: dòng nào hết trước mốc hỏi thì được liệt kê kèm "bán khoảng R/ngày → hết sau khoảng D ngày", và khi được hỏi thì thêm số cần nhập để đủ bán tới mốc. Dòng chưa có lượt bán không được dự báo. Câu dự báo đi luật cứng, không cần LLM; planner cũng có công cụ cùng tên cho câu hỏi ghép.

**Truy vấn bản ghi tổng quát (`query_records`).** Một công cụ đếm, cộng tiền hoặc liệt kê cho 21 loại bản ghi có API danh sách (đơn hàng, khách hàng, nhà cung cấp, sản phẩm, phiếu nhập, trả hàng, vận đơn, hóa đơn, thanh toán, thu chi, khuyến mãi, chuyển kho, kiểm kho, nhân viên, vai trò, chi nhánh, kho, chốt két…), với bộ lọc trạng thái, kỳ (cho phép "từ ngày D đến nay"), địa điểm, loại, từ khóa và khoảng tiền. Bộ lọc API hỗ trợ được gửi thẳng lên NestJS nên quyền và phạm vi dữ liệu vẫn do backend áp dụng. Điều kiện số tiền không có trong API, nên danh sách được sắp theo trường số tiền và ranh giới được tìm bằng tìm kiếm nhị phân trên các trang: đếm đơn trên 100.000 đ trong vài nghìn đơn chỉ cần khoảng log₂(số trang) lần gọi thay vì đọc hết. Câu trả lời luôn nhắc lại đủ điều kiện đã áp dụng (ví dụ "ngày đặt từ 11/09/2026 đến 09/12/2026; tổng tiền trên 100.000 đ") để người hỏi kiểm tra được. Câu đếm đơn giản ("có bao nhiêu nhà cung cấp") đi luật cứng, không gọi LLM; câu đếm có điều kiện mà luật cứng không hiểu hết (số tiền, trạng thái, "từ ngày" không có ngày kết thúc) được chuyển hẳn sang planner thay vì để luật cứng trả một con số bỏ qua điều kiện.

Tên chi nhánh do LLM chép từ câu hỏi và được đối chiếu với API trong code; LLM không thấy danh sách chi nhánh hay mã định danh. Tham số được kiểm tra bằng Pydantic (kỳ báo cáo tối đa một năm, mã đơn đúng định dạng…).

**Chế độ nhiều bước (`AGENT_MODE=multi`).** Vòng lặp lập kế hoạch → gọi công cụ → quan sát, tối đa 4 công cụ. Mỗi bước gửi lại toàn bộ quan sát (không giữ trạng thái phía OpenAI). Khi dùng nhiều công cụ, LLM viết câu tổng hợp; code kiểm tra mọi con số trong câu tổng hợp đều xuất hiện trong kết quả công cụ, nếu không thì trả nguyên kết quả công cụ. Khi chỉ dùng một công cụ, kết quả công cụ được trả nguyên văn.

**Tự kiểm tra trước khi trả lời (`AGENT_SELF_CHECK`, mặc định bật).** Khi Agent gọi `final_answer`, một lượt LLM có cấu trúc đối chiếu bản nháp với câu hỏi: liệt kê từng ý câu hỏi đòi (mỗi con số, danh sách, kỳ, địa điểm, giải thích) và trả `{complete, missing[]}`. Nếu còn thiếu ý và vẫn còn bước, các ý thiếu được đưa lại thành một quan sát để Agent gọi thêm công cụ, tối đa một lần mỗi câu hỏi. Sau đó câu trả lời vẫn qua các kiểm tra cũ (con số phải có trong kết quả công cụ, trích dẫn phải có thật).

**Các bước trợ lý đã làm.** Mỗi yêu cầu có một nhật ký hoạt động bằng tiếng Việt trong `trace` (nhận diện loại câu hỏi, công cụ đã gọi kèm tham số chính, truy vấn tài liệu, câu được chọn, kết quả tự kiểm tra, kiểm tra trích dẫn, dùng lại từ bộ nhớ đệm). API trả về trong trường `activity`; khung chat hiện dưới câu trả lời dạng thu gọn "Các bước trợ lý đã làm (n)". Nhật ký chỉ ghi nhãn và tham số, không ghi dữ liệu doanh nghiệp.

**Thao tác ghi có người duyệt.** Phân công giao lại đơn giao thất bại đi qua ba bước: đề xuất trong chat, xem trước (lưu 5 phút, gắn với người dùng và phiên), xác nhận. Kiểm tra lại phiên bản vận đơn ngay trước khi gọi API ghi; mặc định tắt.

**Phân tích chạy bằng API báo cáo.** Kỳ quá dài mà NestJS từ chối (`RESULT_TOO_LARGE`) được chia đôi đệ quy và cộng lại, vì doanh thu và lãi gộp là tổng theo ngày.

## 5. Vận hành, an toàn, đo lường

- `python -m agent.corpus gaps --repo ..` liệt kê các màn hình frontend chưa có bài hướng dẫn nào trỏ tới; kết hợp với danh sách câu chưa trả lời được trong `admin report` để biết cần viết thêm bài nào.
- Mỗi lượt hỏi ghi vào `assistant_interactions`: nhánh xử lý, công cụ, trạng thái, độ trễ từng bước, số token, chi phí ước tính, nguồn, đánh giá 👍/👎. `python -m agent.admin report` tổng hợp tỉ lệ trả lời, p95, chi phí và các câu chưa trả lời được.
- Hội thoại phía server: 12 lượt gần nhất theo `conversationId`; chỉ đúng người dùng của đúng doanh nghiệp đọc và ghi được.
- Giới hạn số lượt gọi OpenAI theo doanh nghiệp; OpenAI lỗi thì quay về đường không dùng LLM.
- Kiểm thử an toàn trong `qa/smoke.py`: prompt injection, đòi liệt kê công cụ, đòi dữ liệu doanh nghiệp khác; câu trả lời không được chứa chỉ dẫn hệ thống hay tên công cụ.

## 6. Đánh giá

**Bộ dữ liệu.** `knowledge/eval/guides.jsonl`: 142 câu, mỗi câu gán bài đúng. Gồm 58 câu thường, 35 câu không dấu, 15 câu viết tắt, 19 câu diễn đạt khác, 3 câu sai chính tả, 5 câu hỏi nối tiếp (có lịch sử) và 7 câu ngoài phạm vi.

**Chỉ số tìm kiếm.** hit@k (bài đúng nằm trong k kết quả đầu), MRR, nDCG@5, tỉ lệ từ chối đúng câu ngoài phạm vi, độ trễ trung bình và p95, chi phí trên 1.000 câu.

**Chỉ số câu trả lời.** Một LLM chấm điểm (có bài đúng làm tham chiếu) cho điểm đúng 0–2 và điểm bám tài liệu 0–2, cộng `faithfulness` của chế độ abstractive và tỉ lệ từ chối đúng.

**Kết quả (chạy ngày 09/12/2026, embedding chính `text-embedding-3-small`, mô hình `gpt-5.4-mini`).** 135 câu có đáp án, 7 câu ngoài phạm vi. Chi phí ước tính theo bảng giá trong `agent/trace.py`.

*Tìm kiếm:*

| Cấu hình | hit@1 | hit@3 | MRR | nDCG@5 | Từ chối đúng | TB ms | USD/1.000 câu |
|---|---|---|---|---|---|---|---|
| Từ khóa theo âm tiết | 0,800 | 0,852 | 0,826 | 0,833 | 1,0 | — | 0,014 |
| Từ khóa + tách từ + mở rộng viết tắt | 0,889 | 0,926 | 0,907 | 0,912 | 1,0 | 87 | 0,013 |
| Chỉ vector | 0,563 | 0,600 | 0,592 | 0,606 | 0,286 | 473 | 0,013 |
| Hybrid (từ khóa + vector, RRF) | 0,844 | 0,948 | 0,898 | 0,913 | 0,286 | 481 | 0,013 |
| Hybrid, chia đoạn cố định | 0,844 | 0,970 | 0,901 | 0,918 | 0,571 | 467 | 0,013 |
| Hybrid, chia đoạn cha–con | 0,859 | 0,956 | 0,903 | 0,918 | 0,286 | 479 | 0,013 |
| Hybrid + viết lại câu hỏi (LLM) | 0,874 | 0,963 | 0,921 | 0,937 | 0,286 | 2.218 | 0,347 |
| Hybrid + multi-query + HyDE | 0,844 | 0,963 | 0,908 | 0,928 | 0,143 | 2.359 | 0,351 |
| Hybrid + rerank (LLM) | 0,970 | 0,985 | 0,978 | 0,980 | 1,0 | 1.941 | 0,573 |
| Hybrid + tất cả kỹ thuật | 0,978 | 1,000 | 0,989 | 0,992 | 1,0 | 3.839 | 0,938 |
| Hybrid, `text-embedding-3-large` | 0,919 | 0,956 | 0,943 | 0,953 | 0,714 | 387 | 0,016 |
| Chỉ vector, `text-embedding-3-large` | 0,681 | 0,763 | 0,720 | 0,730 | 0,714 | 360 | 0,015 |

hit@3 theo kiểu câu (một số dòng): chỉ vector đạt 0,914 với câu thường và 0,947 với câu diễn đạt khác, nhưng chỉ 0,114 với câu không dấu và 0,133 với câu viết tắt. Từ khóa có tách từ đạt 1,0 với câu viết tắt nhưng 0,842 với câu diễn đạt khác. Câu sai chính tả chỉ được xử lý tốt khi có bước LLM (viết lại hoặc rerank: 1,0, so với 0,333).

*Câu trả lời (LLM chấm, tìm kiếm hybrid):*

| Chế độ | Có trả lời | Đúng (0–2) | Đúng hoàn toàn | Bám tài liệu (0–2) | Faithfulness | Từ chối đúng | TB ms | USD/1.000 câu |
|---|---|---|---|---|---|---|---|---|
| Trả nguyên mục, không LLM | 0,970 | 1,573 | 0,718 | 1,756 | — | 0,286 | 486 | 0,014 |
| Trích câu (extractive) | 0,956 | 1,915 | 0,938 | 1,907 | — | 1,0 | 1.600 | 0,221 |
| Tóm tắt có kiểm chứng (abstractive) | 0,919 | 1,863 | 0,903 | 1,839 | 0,94 | 1,0 | 3.214 | 0,583 |
| Tóm tắt + viết lại + rerank | 0,978 | 1,855 | 0,878 | 1,885 | 0,92 | 1,0 | 7.147 | 1,467 |

**Nhận xét.**

1. *Hai cách tìm bổ sung cho nhau.* Embedding hiểu câu diễn đạt khác nhưng gần như mất tác dụng với tiếng Việt không dấu và viết tắt; từ khóa có tách từ thì ngược lại. Kết hợp hai cách (hybrid) nâng hit@3 từ 0,926 (chỉ từ khóa) lên 0,948. Model embedding lớn hơn cải thiện vector rõ rệt (hit@3 0,600 → 0,763) nhưng hybrid chỉ tăng nhẹ (0,948 → 0,956).
2. *Vector làm giảm khả năng từ chối ở tầng tìm kiếm.* Câu ngoài phạm vi vẫn có "bài gần nhất" vượt ngưỡng cosine 0,45, nên hybrid chỉ từ chối đúng 2/7 câu. Ở tầng trả lời, bước trích câu và bước rerank bằng LLM đều từ chối đúng 7/7, nên người dùng không nhận câu trả lời sai. Đây là lý do không dùng chế độ "trả nguyên mục" trong thực tế.
3. *Rerank là bước đáng giá nhất.* hit@1 tăng từ 0,844 lên 0,970 với khoảng 1,5 giây và 0,56 USD/1.000 câu. Thêm viết lại câu hỏi, multi-query và HyDE chỉ tăng thêm 0,008 hit@1 nhưng gấp đôi độ trễ và chi phí.
4. *Trích câu tốt hơn tóm tắt.* Trích câu có điểm đúng cao nhất (1,915; 93,8% đúng hoàn toàn), nhanh gấp đôi và rẻ hơn 2,6 lần so với tóm tắt có kiểm chứng. Tóm tắt trả lời ít câu hơn (91,9% so với 95,6%) vì bước kiểm chứng loại các câu trả lời không bám tài liệu.
5. *Chia đoạn.* Chia theo tiêu đề, chia cố định và chia cha–con cho kết quả gần nhau (hit@3 0,948–0,970) vì các bài hướng dẫn đều ngắn; giữ chia theo tiêu đề vì trích dẫn rõ mục nguồn.

*Lần chạy thứ hai (cùng ngày): khôi phục dấu và rerank khi trả lời.*

| Cấu hình | hit@1 | hit@3 | MRR | hit@3 câu không dấu | hit@3 câu viết tắt | hit@3 câu sai chính tả |
|---|---|---|---|---|---|---|
| Chỉ vector | 0,556 | 0,607 | 0,589 | 0,114 | 0,133 | 0,000 |
| Chỉ vector + khôi phục dấu | 0,756 | 0,852 | 0,813 | 0,800 | 0,533 | 1,000 |
| Hybrid | 0,852 | 0,948 | 0,901 | 0,943 | 1,000 | 0,333 |
| Hybrid + khôi phục dấu | 0,859 | 0,963 | 0,912 | 0,943 | 1,000 | 1,000 |

| Chế độ trả lời | Có trả lời | Đúng (0–2) | Đúng hoàn toàn | Bám tài liệu (0–2) | TB ms | USD/1.000 câu |
|---|---|---|---|---|---|---|
| Trích câu | 0,956 | 1,876 | 0,899 | 1,899 | 1.880 | 0,220 |
| Trích câu + khôi phục dấu | 0,970 | 1,878 | 0,901 | 1,924 | 1.639 | 0,227 |
| Trích câu + rerank | 0,993 | 1,888 | 0,910 | 1,918 | 3.169 | 0,755 |
| Tóm tắt + viết lại + rerank | 1,000 | 1,896 | 0,919 | 1,889 | 7.285 | 1,492 |

6. *Khôi phục dấu sửa đúng điểm yếu của embedding.* Với câu không dấu, vector tìm đúng 80% thay vì 11%; toàn bộ vector tăng hit@3 từ 0,607 lên 0,852 mà không tốn thêm lời gọi API (độ trễ không đổi). Trong hybrid, phần từ khóa vốn đã xử lý câu không dấu nên mức tăng nhỏ hơn (hit@3 0,948 → 0,963), chủ yếu nhờ câu sai chính tả: bộ khôi phục chỉ chọn dạng từ có trong tài liệu nên vô tình sửa luôn lỗi gõ. Ở tầng trả lời, tỉ lệ có câu trả lời tăng từ 95,6% lên 97,0%, điểm bám tài liệu từ 1,899 lên 1,924. Tính năng được bật mặc định (`RETRIEVAL_DIACRITICS=true`).
7. *Độ dao động giữa hai lần chạy.* Cùng cấu hình "trích câu", điểm đúng là 1,915 ở lần một và 1,876 ở lần hai, do LLM trả lời và LLM chấm điểm đều không tất định. Chênh lệch dưới khoảng 0,04 điểm giữa các chế độ trả lời vì vậy chưa đủ để kết luận; các chỉ số tìm kiếm (không dùng LLM) thì ổn định giữa hai lần.

**Cấu hình chọn cho sản phẩm:** hybrid với `text-embedding-3-small`, tách từ, mở rộng viết tắt và khôi phục dấu, chia theo tiêu đề, trả lời bằng trích câu (`ANSWER_MODE=extractive`, mặc định). Rerank bằng LLM (`RETRIEVAL_RERANK=llm`) là tùy chọn bật thêm khi chấp nhận độ trễ khoảng 3,5 giây; bảng đánh giá có cấu hình `extractive_rerank` để đo riêng tổ hợp này (`python -m agent.evaluation answer --only extractive,extractive_rerank`).

**Câu hỏi thật.** `python -m agent.admin mine` xuất câu bị 👎, câu chưa trả lời được và câu được 👍 từ `assistant_interactions` (đã che liên hệ, bỏ id doanh nghiệp và người dùng, bỏ câu đã có trong bộ đánh giá), kèm gợi ý bài đúng lấy từ nguồn của câu trả lời người dùng đã thấy. Người duyệt sửa nhãn, `python -m agent.admin promote` kiểm tra id bài rồi đưa vào `knowledge/eval/real.jsonl`. Bộ đánh giá đọc cả tệp này và báo riêng kiểu câu `real`, để mọi thay đổi được đo trên câu hỏi thật chứ không chỉ câu do nhóm viết.

**Kiểm thử hồi quy.** GitHub Actions chạy mỗi lần push: kiểm tra kho tài liệu với quyền backend và route frontend, toàn bộ unit test và test trên PostgreSQL/pgvector, rồi đánh giá tìm kiếm từ khóa (không cần OpenAI, khoảng 2 giây) với ngưỡng tối thiểu hit@3 ≥ 0,92, MRR ≥ 0,90, từ chối đúng = 1,0 và khôi phục dấu ≥ 0,95. Ngưỡng tính trên bộ câu do nhóm viết (`--written-only`) để ổn định khi câu hỏi thật được thêm dần.

**Hạn chế.** Bộ câu hỏi do nhóm phát triển viết nên có thể thiên về cách diễn đạt trong tài liệu; quy trình câu hỏi thật ở trên bù dần cho hạn chế này. Điểm do LLM chấm cần đối chiếu với một mẫu do người chấm. Câu sai chính tả mới có 3 câu.
