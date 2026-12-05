-- Repeatable seed for the local ragquanly demo tenant. Run in a single transaction.
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';

CREATE TEMP TABLE rag_quote_actor ON COMMIT DROP AS
SELECT u.id AS user_id, u.business_id
FROM users u
JOIN businesses b ON b.id = u.business_id
JOIN roles r ON (r.business_id, r.id) = (u.business_id, u.role_id)
WHERE u.username = 'ragquanly' AND b.code = 'BIZ_53B626BA88914635' AND r.code = 'MANAGER';

DO $$
BEGIN
  IF current_database() <> 'b2b_system' OR (SELECT count(*) FROM rag_quote_actor) <> 1 THEN
    RAISE EXCEPTION 'Expected the local ragquanly demo tenant';
  END IF;
  PERFORM id FROM businesses WHERE id = (SELECT business_id FROM rag_quote_actor) FOR UPDATE;
END $$;

INSERT INTO crm_catalog_entries (business_id, kind, name, name_key, description)
SELECT a.business_id, c.kind::crm_catalog_kind, c.name, lower(c.name), c.description
FROM rag_quote_actor a CROSS JOIN (VALUES
  ('CUSTOMER_GROUP', 'Khách bán lẻ', 'Khách mua lẻ tại cửa hàng.'),
  ('CUSTOMER_GROUP', 'Đại lý khu vực', 'Đại lý mua định kỳ theo bảng giá bán sỉ.'),
  ('CUSTOMER_GROUP', 'Doanh nghiệp', 'Khách hàng mua cho văn phòng hoặc nhiều địa điểm.'),
  ('CUSTOMER_GROUP', 'Nhà hàng và quán cà phê', 'Khách đặt hàng theo tuần hoặc theo ca.'),
  ('CUSTOMER_GROUP', 'Khách hàng thân thiết', 'Khách mua thường xuyên và có ưu đãi riêng.'),
  ('CUSTOMER_GROUP', 'Cửa hàng tiện lợi', 'Khách nhập hàng cho điểm bán.'),
  ('CUSTOMER_GROUP', 'Khách hàng mới', 'Khách đang được tư vấn và gửi báo giá.'),
  ('CUSTOMER_GROUP', 'Đối tác phân phối', 'Đối tác phụ trách phân phối theo địa bàn.'),
  ('POSITION', 'Chủ cửa hàng', NULL),
  ('POSITION', 'Quản lý chi nhánh', NULL),
  ('POSITION', 'Trưởng bộ phận thu mua', NULL),
  ('POSITION', 'Nhân viên thu mua', NULL),
  ('POSITION', 'Kế toán công nợ', NULL),
  ('POSITION', 'Kế toán trưởng', NULL),
  ('POSITION', 'Điều phối giao nhận', NULL),
  ('POSITION', 'Thủ kho', NULL),
  ('POSITION', 'Người nhận hàng', NULL),
  ('POSITION', 'Giám đốc vận hành', NULL)
) c(kind, name, description)
ON CONFLICT (business_id, kind, name_key) DO NOTHING;

WITH sample_quotes AS (
  SELECT a.business_id, a.user_id, b.id AS branch_id, c.id AS customer_id, c.name AS customer_name,
         'RAG-X-BG-' || lpad(g.n::text, 5, '0') AS code, g.n,
         (ARRAY['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'CANCELLED'])[g.n % 5 + 1]::quotation_status AS status,
         current_date + CASE WHEN g.n % 5 < 2 THEN 7 + g.n % 30 ELSE -(g.n % 40) END AS valid_until,
         current_date - g.n % 75 + time '08:00' AS created_at
  FROM rag_quote_actor a CROSS JOIN generate_series(1, 1600) g(n)
  JOIN customers c ON c.business_id = a.business_id AND c.status = 'ACTIVE'
                  AND c.code = 'RAG-X-KH-' || lpad((((g.n * 17) % 2400) + 1)::text, 5, '0')
  JOIN branches b ON b.business_id = a.business_id AND b.id = c.home_branch_id AND b.status = 'ACTIVE'
), lines AS (
  SELECT q.business_id, q.code, p.id AS product_id, p.code AS item_code, p.name AS item_name,
         p.unit, 2 + (q.n + g.line) % 16 AS quantity, p.selling_price AS unit_price,
         round((2 + (q.n + g.line) % 16) * p.selling_price, 4) AS line_total, g.line
  FROM sample_quotes q CROSS JOIN generate_series(1, 3) g(line)
  JOIN products p ON p.business_id = q.business_id AND p.status = 'ACTIVE'
                 AND p.code = 'RAG-' || lpad(((q.n * 13 + g.line * 109) % 24000 + 1)::text, 5, '0')
), totals AS (
  SELECT business_id, code, sum(line_total) AS amount FROM lines GROUP BY business_id, code HAVING count(*) = 3
), created AS (
  INSERT INTO quotations (business_id, branch_id, customer_id, created_by, code, customer_name, status, valid_until,
                          note, total_amount, created_at, updated_at)
  SELECT q.business_id, q.branch_id, q.customer_id, q.user_id, q.code, q.customer_name, q.status, q.valid_until,
         'Báo giá mẫu. Giá tính theo dòng hàng, hiệu lực theo ngày ghi trên báo giá.',
         t.amount, least(q.created_at::timestamptz, now()), least(q.created_at::timestamptz, now())
  FROM sample_quotes q JOIN totals t USING (business_id, code)
  ON CONFLICT (business_id, code) DO NOTHING
  RETURNING id, business_id, code
)
INSERT INTO quotation_items (business_id, quotation_id, product_id, item_code, item_name, unit,
                             quantity, unit_price, line_total, sequence)
SELECT q.business_id, q.id, l.product_id, l.item_code, l.item_name, l.unit, l.quantity, l.unit_price, l.line_total, l.line
FROM created q JOIN lines l USING (business_id, code);
