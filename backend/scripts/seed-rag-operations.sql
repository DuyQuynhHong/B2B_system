-- One-time seed for the local ragquanly demo tenant. Execute in a single transaction.
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';

CREATE TEMP TABLE rag_actor ON COMMIT DROP AS
SELECT u.id AS user_id, u.business_id, b.name AS business_name
FROM users u
JOIN businesses b ON b.id = u.business_id
JOIN roles r ON (r.business_id, r.id) = (u.business_id, u.role_id)
WHERE u.username = 'ragquanly' AND b.code = 'BIZ_53B626BA88914635' AND r.code = 'MANAGER';

DO $$
BEGIN
  IF current_database() <> 'b2b_system' OR (SELECT count(*) FROM rag_actor) <> 1 THEN
    RAISE EXCEPTION 'Expected the local ragquanly demo tenant';
  END IF;
  PERFORM 1 FROM businesses WHERE id = (SELECT business_id FROM rag_actor) FOR UPDATE;
  IF EXISTS (SELECT 1 FROM orders JOIN rag_actor USING (business_id) WHERE code = 'RAG-X-DH-00001') THEN
    RAISE EXCEPTION 'RAG operations seed is already installed';
  END IF;
END $$;


CREATE TEMP TABLE rag_branches ON COMMIT DROP AS
SELECT row_number() OVER (ORDER BY b.name)::int AS n, b.id, b.name, w.id AS warehouse_id
FROM branches b
JOIN rag_actor a USING (business_id)
JOIN warehouses w ON w.business_id = b.business_id AND w.branch_id = b.id
WHERE b.status = 'ACTIVE' AND w.code = 'BRANCH-STOCK-' || b.id;

CREATE TEMP TABLE rag_warehouses ON COMMIT DROP AS
SELECT row_number() OVER (ORDER BY w.code)::int AS n, w.id
FROM warehouses w JOIN rag_actor USING (business_id)
WHERE w.branch_id IS NULL AND w.code IN ('MAIN', 'RAG-KHO-02') AND w.status = 'ACTIVE';

DO $$
BEGIN
  IF (SELECT count(*) FROM rag_branches) <> 2 OR (SELECT count(*) FROM rag_warehouses) <> 2 THEN
    RAISE EXCEPTION 'Expected two demo branches and two independent warehouses';
  END IF;
END $$;

CREATE TEMP TABLE rag_categories ON COMMIT DROP AS
SELECT n, gen_random_uuid() AS id, name
FROM unnest(ARRAY['Đồ uống', 'Thực phẩm khô', 'Gia vị', 'Hàng gia dụng', 'Đồ ăn nhẹ', 'Hàng thiết yếu'])
  WITH ORDINALITY AS names(name, n);

INSERT INTO categories (id, business_id, name, description)
SELECT c.id, a.business_id, '[Demo] ' || c.name, 'Nhóm hàng giả lập cho trợ lý'
FROM rag_actor a CROSS JOIN rag_categories c;

CREATE TEMP TABLE rag_brands ON COMMIT DROP AS
SELECT n, gen_random_uuid() AS id FROM generate_series(1, 24) AS n;

INSERT INTO brands (id, business_id, name, description)
SELECT b.id, a.business_id, 'Nhãn demo ' || lpad(b.n::text, 2, '0'), 'Thương hiệu giả lập'
FROM rag_actor a CROSS JOIN rag_brands b;

WITH demo_products AS (
  SELECT p.id, row_number() OVER (ORDER BY p.code) - 1 AS n
  FROM products p JOIN rag_actor USING (business_id)
  WHERE p.code ~ '^RAG-[0-9]{5}$'
)
UPDATE products p
SET category_id = coalesce(p.category_id, c.id), brand_id = coalesce(p.brand_id, b.id)
FROM demo_products d
JOIN rag_categories c ON c.n = d.n % 6 + 1
JOIN rag_brands b ON b.n = (d.n / 6) % 24 + 1
CROSS JOIN rag_actor a
WHERE p.business_id = a.business_id AND p.id = d.id
  AND (p.category_id IS NULL OR p.brand_id IS NULL);

CREATE TEMP TABLE rag_combos ON COMMIT DROP AS
SELECT n, gen_random_uuid() AS id FROM generate_series(1, 40) AS n;

INSERT INTO combos (id, business_id, category_id, code, name, selling_price, description)
SELECT k.id, a.business_id, c.id, 'RAG-X-COMBO-' || lpad(k.n::text, 3, '0'),
       'Combo ' || c.name || ' ' || k.n, 159000 + k.n * 1000, 'Combo hàng mẫu'
FROM rag_actor a CROSS JOIN rag_combos k JOIN rag_categories c ON c.n = (k.n - 1) % 6 + 1;

INSERT INTO combo_items (business_id, combo_id, product_id, quantity)
SELECT a.business_id, k.id, p.id, line % 2 + 1
FROM rag_actor a CROSS JOIN rag_combos k CROSS JOIN generate_series(1, 3) AS line
JOIN products p ON p.code = 'RAG-' || lpad((3 * (k.n - 1) + line)::text, 5, '0')
WHERE p.business_id = a.business_id;

CREATE TEMP TABLE rag_staff ON COMMIT DROP AS
SELECT g.n, gen_random_uuid() AS id, b.id AS branch_id, b.warehouse_id,
       CASE WHEN g.n % 6 = 0 THEN 'ACCOUNTANT' WHEN g.n % 6 IN (1, 2) THEN 'WAREHOUSE' ELSE 'SALES' END AS role
FROM generate_series(1, 48) AS g(n) JOIN rag_branches b ON b.n = g.n % 2 + 1;

INSERT INTO users (id, business_id, branch_id, warehouse_id, role_id, username, full_name,
                   password_hash, email, hire_date, status)
SELECT s.id, a.business_id, s.branch_id, s.warehouse_id, r.id,
       'ragquanly.demo.' || lpad(s.n::text, 3, '0'),
       (ARRAY['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Linh', 'Minh'])[(s.n - 1) % 8 + 1] || ' Demo ' || s.n,
       '!demo-login-disabled', format('ragquanly.demo.%s@example.test', s.n), current_date - 150 - s.n,
       CASE WHEN s.n <= 44 THEN 'ACTIVE' ELSE 'INACTIVE' END::entity_status
FROM rag_actor a CROSS JOIN rag_staff s JOIN roles r ON r.code = s.role
WHERE r.business_id = a.business_id;

INSERT INTO employee_schedules (business_id, user_id, branch_id, work_date, starts_at, ends_at, status, note)
SELECT a.business_id, s.id, s.branch_id, current_date + offset_day,
       current_date + offset_day + time '08:00', current_date + offset_day + time '17:00',
       CASE WHEN offset_day < 0 THEN 'COMPLETED' ELSE 'SCHEDULED' END::schedule_status, 'Ca làm mẫu'
FROM rag_actor a CROSS JOIN rag_staff s CROSS JOIN generate_series(-56, 14) AS offset_day
WHERE s.n <= 44 AND extract(isodow FROM current_date + offset_day) < 7;

INSERT INTO staff_attendance (business_id, user_id, work_date, checked_in_at, checked_out_at)
SELECT a.business_id, s.id, current_date - day,
       CASE WHEN day = 0 THEN greatest(current_date::timestamptz, now() - interval '40 minutes')
            ELSE (current_date - day + time '08:00')::timestamptz + (s.n % 18) * interval '1 minute' END,
       CASE WHEN day > 0 THEN (current_date - day + time '17:00')::timestamptz END
FROM rag_actor a CROSS JOIN rag_staff s CROSS JOIN generate_series(0, 56) AS day
WHERE (day = 0 AND s.n <= 18)
   OR (day > 0 AND s.n <= 44 AND (day + s.n) % 11 <> 0
       AND extract(isodow FROM current_date - day) < 7);

INSERT INTO staff_schedule_requests (business_id, user_id, branch_id, work_date, starts_at, ends_at,
                                     note, status, reviewed_at, reviewed_by_id)
SELECT a.business_id, s.id, s.branch_id, current_date + s.n % 14 + 1,
       current_date + s.n % 14 + 1 + time '09:00', current_date + s.n % 14 + 1 + time '18:00',
       'Đổi ca mẫu',
       CASE s.n % 3 WHEN 0 THEN 'PENDING' WHEN 1 THEN 'APPROVED' ELSE 'REJECTED' END::staff_schedule_request_status,
       CASE WHEN s.n % 3 <> 0 THEN now() END, CASE WHEN s.n % 3 <> 0 THEN a.user_id END
FROM rag_actor a CROSS JOIN rag_staff s WHERE s.n <= 30;

INSERT INTO holidays (business_id, name, holiday_date, description)
SELECT a.business_id, h.name, current_date + h.days, 'Lịch nghỉ giả lập'
FROM rag_actor a CROSS JOIN (VALUES ('[Demo] Nghỉ bảo trì cửa hàng', 10), ('[Demo] Tổng kết năm', 27),
                                    ('[Demo] Nghỉ đào tạo nội bộ', -17)) AS h(name, days);

CREATE TEMP TABLE rag_customers ON COMMIT DROP AS
SELECT g.n, gen_random_uuid() AS id, b.id AS branch_id
FROM generate_series(1, 2400) AS g(n) JOIN rag_branches b ON b.n = g.n % 2 + 1;
CREATE UNIQUE INDEX ON rag_customers (n);

INSERT INTO customers (id, business_id, home_branch_id, code, name, email, address, status, created_at)
SELECT c.id, a.business_id, c.branch_id, 'RAG-X-KH-' || lpad(c.n::text, 5, '0'),
       (ARRAY['Khách lẻ', 'Hộ gia đình', 'Cửa hàng', 'Đại lý'])[(c.n - 1) % 4 + 1] || ' demo ' || c.n,
       format('rag.customer.%s@example.test', c.n), 'Địa chỉ giao hàng giả lập',
       CASE WHEN c.n % 29 = 0 THEN 'INACTIVE' ELSE 'ACTIVE' END::entity_status, now() - interval '160 days'
FROM rag_actor a CROSS JOIN rag_customers c;

CREATE TEMP TABLE rag_promotions ON COMMIT DROP AS
SELECT n, gen_random_uuid() AS id, 'RAG-X-KM-' || lpad(n::text, 3, '0') AS code
FROM generate_series(1, 36) AS n;

INSERT INTO promotions (id, business_id, code, name, discount_type, discount_value, min_order_amount,
                        start_at, end_at, status, scope, category_ids, product_ids, description)
SELECT k.id, a.business_id, k.code, 'Ưu đãi demo ' || k.n,
       'FIXED_AMOUNT', 5000, 20000, now() - interval '150 days',
       CASE WHEN k.n > 30 THEN now() - interval '5 days' ELSE now() + interval '45 days' END,
       CASE WHEN k.n BETWEEN 25 AND 30 THEN 'INACTIVE' ELSE 'ACTIVE' END::entity_status,
       CASE WHEN k.n <= 12 OR k.n > 30 THEN 'ALL' WHEN k.n <= 24 THEN 'CATEGORY' ELSE 'PRODUCT' END::promotion_scope,
       CASE WHEN k.n BETWEEN 13 AND 24 THEN ARRAY[c.id] ELSE ARRAY[]::uuid[] END,
       CASE WHEN k.n BETWEEN 25 AND 30 THEN ARRAY[p.id] ELSE ARRAY[]::uuid[] END,
       'Voucher giả lập phục vụ kiểm thử'
FROM rag_actor a CROSS JOIN rag_promotions k JOIN rag_categories c ON c.n = (k.n - 1) % 6 + 1
JOIN products p ON p.code = 'RAG-' || lpad(k.n::text, 5, '0')
WHERE p.business_id = a.business_id;

INSERT INTO promotion_branches (business_id, promotion_id, branch_id)
SELECT a.business_id, k.id, b.id
FROM rag_actor a CROSS JOIN rag_promotions k JOIN rag_branches b ON b.n = k.n % 2 + 1
WHERE k.n > 12;

CREATE TEMP TABLE rag_stock ON COMMIT DROP AS
SELECT b.n AS branch_no, i.warehouse_id, i.product_id, p.code, p.name, p.unit,
       i.average_cost, p.selling_price,
       row_number() OVER (PARTITION BY b.id ORDER BY md5(p.code)) AS n
FROM inventories i
JOIN rag_actor a USING (business_id)
JOIN rag_branches b ON b.warehouse_id = i.warehouse_id
JOIN products p ON (p.business_id, p.id) = (i.business_id, i.product_id)
WHERE p.code ~ '^RAG-[0-9]{5}$' AND p.status = 'ACTIVE' AND i.quantity - i.reserved_quantity >= 80
  AND NOT EXISTS (
    SELECT 1 FROM inventory_transactions t
    WHERE (t.business_id, t.warehouse_id, t.product_id) = (i.business_id, i.warehouse_id, i.product_id)
      AND t.created_at >= current_date - 120
  );
CREATE UNIQUE INDEX ON rag_stock (branch_no, n);

DO $$
BEGIN
  IF (SELECT count(*) FROM rag_stock WHERE n <= 900) <> 1800 THEN
    RAISE EXCEPTION 'Insufficient demo stock for both branches';
  END IF;
END $$;

CREATE TEMP TABLE rag_orders ON COMMIT DROP AS
SELECT g.n, gen_random_uuid() AS id, b.n AS branch_no, b.id AS branch_id, b.warehouse_id,
       c.id AS customer_id, s.id AS seller_id, shipper.id AS shipper_id,
       (g.n % 5 IN (0, 1) OR (g.n > 6800 AND (g.n - 1) % 6 = 4)) AS has_delivery,
       'RAG-X-DH-' || lpad(g.n::text, 5, '0') AS code,
       least(now() - interval '4 minutes',
             (current_date - (g.n - 1) % 120 + time '08:00')::timestamptz + (g.n % 480) * interval '1 minute') AS event_at,
       CASE WHEN g.n > 6800 THEN (ARRAY['DRAFT', 'CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING', 'CANCELLED'])[(g.n - 1) % 6 + 1]
            ELSE 'COMPLETED' END::order_status AS status,
       CASE WHEN g.n % 7 = 0 AND g.n <= 6800 THEN (g.n % 12) + 1 END AS promo_no,
       CASE WHEN g.n % 4 IN (0,1) THEN 'CASH' WHEN g.n % 4 = 2 THEN 'BANK_TRANSFER' ELSE 'CARD' END::payment_method AS method
FROM generate_series(1, 7200) AS g(n)
JOIN rag_branches b ON b.n = (((g.n - 1) / 3) + ((g.n - 1) / 120)) % 2 + 1
JOIN rag_customers c ON c.n = (g.n * 17) % 2400 + 1
JOIN rag_staff s ON s.n = CASE WHEN b.n = 1 THEN 4 ELSE 3 END
JOIN rag_staff shipper ON shipper.n = CASE WHEN b.n = 1 THEN 10 ELSE 9 END;
CREATE UNIQUE INDEX ON rag_orders (id);

CREATE TEMP TABLE rag_lines ON COMMIT DROP AS
SELECT o.id AS order_id, line, gen_random_uuid() AS id, s.product_id, s.code, s.name, s.unit,
       s.average_cost, s.selling_price, 2 + (o.n + line) % 4 AS quantity
FROM rag_orders o CROSS JOIN generate_series(1, 3) AS line
JOIN rag_stock s ON s.branch_no = o.branch_no
                AND s.n = (((o.n - 1) / 6) * 7 + line * 277 + o.n % 6) % 900 + 1;
CREATE INDEX ON rag_lines (order_id);

CREATE TEMP TABLE rag_totals ON COMMIT DROP AS
SELECT order_id, sum(quantity * selling_price) AS subtotal FROM rag_lines GROUP BY order_id;

INSERT INTO orders (id, business_id, branch_id, warehouse_id, customer_id, created_by, seller_id, responsible_id,
                    code, channel, fulfillment_type, order_date, status, subtotal, total_amount, payment_status,
                    promotion_id, promotion_code, promotion_discount_type, promotion_discount_value,
                    promotion_discount_amount, completed_at, cancelled_at, stock_posted_at, note, created_at)
SELECT o.id, a.business_id, o.branch_id, o.warehouse_id, o.customer_id, o.seller_id, o.seller_id, o.seller_id,
       o.code, CASE WHEN o.has_delivery THEN 'DELIVERY' ELSE 'POS' END::order_channel,
       CASE WHEN o.has_delivery THEN 'DELIVERY' ELSE 'TAKEAWAY' END, o.event_at, o.status, t.subtotal,
       t.subtotal - CASE WHEN k.id IS NOT NULL THEN 5000 ELSE 0 END,
       CASE WHEN o.status <> 'COMPLETED' THEN 'UNPAID'
            WHEN o.n % 25 = 0 THEN 'PARTIALLY_REFUNDED' ELSE 'PAID' END::order_payment_status,
       k.id, k.code, CASE WHEN k.id IS NOT NULL THEN 'FIXED_AMOUNT' END::discount_type,
       CASE WHEN k.id IS NOT NULL THEN 5000 END, CASE WHEN k.id IS NOT NULL THEN 5000 ELSE 0 END,
       CASE WHEN o.status = 'COMPLETED' THEN o.event_at + interval '3 minutes' END,
       CASE WHEN o.status = 'CANCELLED' THEN o.event_at + interval '3 minutes' END,
       CASE WHEN o.status = 'COMPLETED' THEN o.event_at + interval '3 minutes' END,
       'Đơn bán giả lập', o.event_at
FROM rag_actor a CROSS JOIN rag_orders o JOIN rag_totals t ON t.order_id = o.id
LEFT JOIN rag_promotions k ON k.n = o.promo_no;

INSERT INTO order_items (id, business_id, order_id, item_type, product_id, item_code, item_name,
                         unit, quantity, unit_price, cost_price, line_total, created_at)
SELECT l.id, a.business_id, o.id, 'PRODUCT', l.product_id, l.code, l.name,
       l.unit, l.quantity, l.selling_price, l.average_cost, l.quantity * l.selling_price, o.event_at
FROM rag_actor a CROSS JOIN rag_orders o JOIN rag_lines l ON l.order_id = o.id;

INSERT INTO order_item_components (business_id, order_item_id, product_id, quantity_per_item, unit_cost, created_at)
SELECT a.business_id, l.id, l.product_id, 1, l.average_cost, o.event_at
FROM rag_actor a CROSS JOIN rag_orders o JOIN rag_lines l ON l.order_id = o.id;

INSERT INTO deliveries (business_id, order_id, assigned_to, code, recipient_name, recipient_phone, delivery_address,
                        status, assigned_at, started_at, delivered_at, failure_reason, created_at)
SELECT a.business_id, o.id,
       CASE WHEN o.status NOT IN ('DRAFT', 'CANCELLED')
            THEN CASE WHEN o.n % 17 = 0 THEN a.user_id ELSE o.shipper_id END END,
       'RAG-X-GH-' || lpad(o.n::text, 5, '0'), c.name, '0000000000', 'Điểm nhận hàng demo',
       CASE o.status WHEN 'COMPLETED' THEN 'DELIVERED' WHEN 'DELIVERING' THEN 'DELIVERING'
            WHEN 'READY_TO_DELIVER' THEN 'ASSIGNED'
            WHEN 'CANCELLED' THEN 'CANCELLED' ELSE 'PENDING' END::delivery_status,
       CASE WHEN o.status NOT IN ('DRAFT', 'CANCELLED') THEN o.event_at END,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERING') THEN o.event_at + interval '1 minute' END,
       CASE WHEN o.status = 'COMPLETED' THEN o.event_at + interval '2 minutes' END, NULL, o.event_at
FROM rag_actor a CROSS JOIN rag_orders o JOIN customers c ON c.id = o.customer_id AND c.business_id = a.business_id
WHERE o.has_delivery;

INSERT INTO payments (business_id, order_id, branch_id, created_by, method, amount, received_amount,
                      change_amount, status, payment_date, idempotency_key, created_at)
SELECT a.business_id, o.id, o.branch_id, o.seller_id, o.method, d.total_amount,
       CASE WHEN o.method = 'CASH' THEN d.total_amount + (o.n % 3) * 1000 END,
       CASE WHEN o.method = 'CASH' THEN (o.n % 3) * 1000 END, 'COMPLETED',
       o.event_at + interval '2 minutes', 'RAG-X-PAY-' || o.n, o.event_at + interval '2 minutes'
FROM rag_actor a CROSS JOIN rag_orders o JOIN orders d ON d.id = o.id AND d.business_id = a.business_id
WHERE o.status = 'COMPLETED';

INSERT INTO invoices (business_id, order_id, invoice_no, invoice_date, subtotal, discount_amount, total_amount,
                      status, seller_snapshot, buyer_snapshot, items_snapshot, issued_at, created_at)
SELECT a.business_id, o.id, 'RAG-X-HD-' || lpad(o.n::text, 5, '0'), o.event_at::date, d.subtotal,
       d.promotion_discount_amount, d.total_amount, 'ISSUED',
       jsonb_build_object('name', a.business_name), jsonb_build_object('name', c.name, 'code', c.code),
       snapshots.items, d.completed_at, d.completed_at
FROM rag_actor a CROSS JOIN rag_orders o
JOIN orders d ON d.id = o.id AND d.business_id = a.business_id
JOIN customers c ON c.id = o.customer_id AND c.business_id = a.business_id
JOIN LATERAL (
  SELECT jsonb_agg(jsonb_build_object('itemCode', l.code, 'itemName', l.name, 'unit', l.unit,
                                     'quantity', l.quantity, 'unitPrice', l.selling_price,
                                     'lineTotal', l.quantity * l.selling_price) ORDER BY l.line) AS items
  FROM rag_lines l WHERE l.order_id = o.id
) snapshots ON true WHERE o.status = 'COMPLETED';

CREATE TEMP TABLE rag_returns ON COMMIT DROP AS
SELECT o.*, gen_random_uuid() AS return_id, gen_random_uuid() AS line_id,
       l.id AS order_item_id, l.product_id, l.average_cost,
       round(l.selling_price * d.total_amount / d.subtotal, 4) AS refund_amount,
       least(now() - interval '30 seconds', o.event_at + interval '10 minutes') AS returned_at,
       o.n % 25 = 0 AS completed
FROM rag_actor a CROSS JOIN rag_orders o
JOIN orders d ON d.id = o.id AND d.business_id = a.business_id
JOIN rag_lines l ON l.order_id = o.id AND l.line = 1
WHERE o.status = 'COMPLETED' AND (o.n % 25 = 0 OR o.n % 37 = 0);

INSERT INTO returns (id, business_id, order_id, warehouse_id, created_by, code, reason, status,
                     refund_amount, received_at, completed_at, created_at)
SELECT r.return_id, a.business_id, r.id, r.warehouse_id, r.seller_id, 'RAG-X-TH-' || lpad(r.n::text, 5, '0'),
       'Khách đổi sản phẩm mẫu', CASE WHEN r.completed THEN 'COMPLETED' ELSE 'DRAFT' END::return_status,
       r.refund_amount, CASE WHEN r.completed THEN r.returned_at END,
       CASE WHEN r.completed THEN r.returned_at END, r.returned_at
FROM rag_actor a CROSS JOIN rag_returns r;

INSERT INTO return_items (id, business_id, return_id, order_id, order_item_id, quantity, condition, refund_amount, created_at)
SELECT r.line_id, a.business_id, r.return_id, r.id, r.order_item_id, 1, 'RESALABLE', r.refund_amount, r.returned_at
FROM rag_actor a CROSS JOIN rag_returns r;

INSERT INTO refunds (business_id, order_id, return_id, payment_id, created_by, method, amount, status, reason,
                     refunded_at, idempotency_key, created_at)
SELECT a.business_id, r.id, r.return_id, p.id, r.seller_id, p.method, r.refund_amount, 'COMPLETED',
       'Hoàn một sản phẩm demo', r.returned_at, 'RAG-X-REFUND-' || r.n, r.returned_at
FROM rag_actor a CROSS JOIN rag_returns r JOIN payments p ON p.order_id = r.id AND p.business_id = a.business_id
WHERE r.completed;

CREATE TEMP TABLE rag_moves (
  warehouse_id uuid NOT NULL, product_id uuid NOT NULL, type inventory_transaction_type NOT NULL,
  quantity numeric NOT NULL, unit_cost numeric NOT NULL, reference_type text NOT NULL,
  reference_id uuid NOT NULL, item_id uuid NOT NULL, created_at timestamptz NOT NULL
) ON COMMIT DROP;

INSERT INTO rag_moves
SELECT o.warehouse_id, l.product_id, 'SALE_OUT', -l.quantity, l.average_cost,
       'ORDER', o.id, l.id, o.event_at + interval '3 minutes'
FROM rag_orders o JOIN rag_lines l ON l.order_id = o.id WHERE o.status = 'COMPLETED';

INSERT INTO rag_moves
SELECT r.warehouse_id, r.product_id, 'RETURN_IN', 1, r.average_cost, 'RETURN', r.return_id, r.line_id, r.returned_at
FROM rag_returns r WHERE r.completed;

INSERT INTO stock_reservations (business_id, order_id, order_item_id, warehouse_id, product_id, quantity, status, created_at)
SELECT a.business_id, o.id, l.id, o.warehouse_id, l.product_id, l.quantity, 'ACTIVE', now()
FROM rag_actor a CROSS JOIN rag_orders o JOIN rag_lines l ON l.order_id = o.id
WHERE o.status IN ('CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING');

CREATE TEMP TABLE rag_transfers ON COMMIT DROP AS
SELECT g.n, gen_random_uuid() AS id, gen_random_uuid() AS item_id, b.warehouse_id AS source_id, w.id AS target_id,
       s.product_id, s.average_cost, 1 + g.n % 4 AS quantity,
       least(now() - interval '10 minutes', (current_date - g.n % 75 + time '10:00')::timestamptz) AS event_at,
       CASE WHEN g.n % 10 < 6 THEN 'RECEIVED' WHEN g.n % 10 < 8 THEN 'IN_TRANSIT'
            WHEN g.n % 10 = 8 THEN 'PREPARING' ELSE 'DRAFT' END::transfer_status AS status
FROM generate_series(1, 240) AS g(n)
JOIN rag_branches b ON b.n = g.n % 2 + 1
JOIN rag_warehouses w ON w.n = ((g.n - 1) / 2) % 2 + 1
JOIN rag_stock s ON s.branch_no = b.n AND s.n = 900 + g.n;

INSERT INTO stock_transfers (id, business_id, source_warehouse_id, target_warehouse_id, created_by,
                             code, transfer_date, status, sent_at, received_at, note, created_at)
SELECT t.id, a.business_id, t.source_id, t.target_id, a.user_id,
       'RAG-X-CK-' || lpad(t.n::text, 5, '0'), t.event_at::date, t.status,
       CASE WHEN t.status IN ('IN_TRANSIT', 'RECEIVED') THEN t.event_at END,
       CASE WHEN t.status = 'RECEIVED' THEN t.event_at + interval '5 minutes' END,
       'Phiếu chuyển giả lập', t.event_at
FROM rag_actor a CROSS JOIN rag_transfers t;

INSERT INTO stock_transfer_items (id, business_id, transfer_id, product_id, quantity, unit_cost, created_at)
SELECT t.item_id, a.business_id, t.id, t.product_id, t.quantity, t.average_cost, t.event_at
FROM rag_actor a CROSS JOIN rag_transfers t;

INSERT INTO rag_moves
SELECT source_id, product_id, 'TRANSFER_OUT'::inventory_transaction_type, -quantity, average_cost, 'STOCK_TRANSFER', id, item_id, event_at
FROM rag_transfers WHERE status IN ('IN_TRANSIT', 'RECEIVED')
UNION ALL
SELECT target_id, product_id, 'TRANSFER_IN'::inventory_transaction_type, quantity, average_cost, 'STOCK_TRANSFER', id, item_id, event_at + interval '5 minutes'
FROM rag_transfers WHERE status = 'RECEIVED';

CREATE TEMP TABLE rag_adjustments ON COMMIT DROP AS
SELECT g.n, gen_random_uuid() AS id, gen_random_uuid() AS item_id, w.id AS warehouse_id,
       i.product_id, i.quantity, i.version, i.average_cost, t.incoming,
       CASE WHEN g.n % 2 = 0 THEN 2 ELSE -1 END AS delta
FROM generate_series(1, 96) AS g(n) JOIN rag_warehouses w ON w.n = (g.n - 1) % 2 + 1
CROSS JOIN rag_actor a
JOIN products p ON p.business_id = a.business_id AND p.code = 'RAG-' || lpad(g.n::text, 5, '0')
JOIN inventories i ON (i.business_id, i.warehouse_id, i.product_id) = (a.business_id, w.id, p.id)
LEFT JOIN LATERAL (
  SELECT coalesce(sum(m.quantity), 0) AS incoming FROM rag_moves m
  WHERE (m.warehouse_id, m.product_id) = (i.warehouse_id, i.product_id)
) t ON true
WHERE i.quantity + t.incoming >= 2;

INSERT INTO stock_adjustments (id, business_id, warehouse_id, created_by, code, reason, status, confirmed_at, posted_at)
SELECT j.id, a.business_id, j.warehouse_id, a.user_id, 'RAG-X-DC-' || lpad(j.n::text, 5, '0'),
       'Kiểm đếm mẫu', CASE WHEN j.n <= 64 THEN 'POSTED' ELSE 'DRAFT' END::adjustment_status,
       CASE WHEN j.n <= 64 THEN now() END, CASE WHEN j.n <= 64 THEN now() END
FROM rag_actor a CROSS JOIN rag_adjustments j;

INSERT INTO stock_adjustment_items (id, business_id, adjustment_id, product_id, system_quantity, actual_quantity, inventory_version)
SELECT j.item_id, a.business_id, j.id, j.product_id, j.quantity + j.incoming,
       j.quantity + j.incoming + j.delta, j.version + CASE WHEN j.incoming <> 0 THEN 1 ELSE 0 END
FROM rag_actor a CROSS JOIN rag_adjustments j;

INSERT INTO rag_moves
SELECT j.warehouse_id, j.product_id, CASE WHEN j.delta > 0 THEN 'ADJUSTMENT_IN' ELSE 'ADJUSTMENT_OUT' END::inventory_transaction_type,
       j.delta, j.average_cost, 'STOCK_ADJUSTMENT', j.id, j.item_id, now()
FROM rag_adjustments j WHERE j.n <= 64;

INSERT INTO inventory_transactions (business_id, warehouse_id, product_id, created_by, type, quantity, unit_cost,
                                    reference_type, reference_id, reference_item_id, operation_key, created_at)
SELECT a.business_id, m.warehouse_id, m.product_id, a.user_id, m.type, m.quantity, m.unit_cost,
       m.reference_type, m.reference_id, m.item_id, 'rag-operations:' || m.type || ':' || m.item_id, m.created_at
FROM rag_actor a CROSS JOIN rag_moves m;

WITH deltas AS (
  SELECT warehouse_id, product_id, sum(quantity) AS quantity_delta, 0 AS reserved_delta,
         sum(quantity * unit_cost) FILTER (WHERE type = 'TRANSFER_IN') AS transfer_value,
         sum(quantity) FILTER (WHERE type = 'TRANSFER_IN') AS transfer_qty
  FROM rag_moves GROUP BY warehouse_id, product_id
  UNION ALL
  SELECT r.warehouse_id, r.product_id, 0, sum(r.quantity), NULL, NULL
  FROM stock_reservations r JOIN rag_orders o ON o.id = r.order_id JOIN rag_actor a ON a.business_id = r.business_id
  GROUP BY r.warehouse_id, r.product_id
), grouped AS (
  SELECT warehouse_id, product_id, sum(quantity_delta) AS quantity_delta, sum(reserved_delta) AS reserved_delta,
         sum(transfer_value) AS transfer_value, sum(transfer_qty) AS transfer_qty
  FROM deltas GROUP BY warehouse_id, product_id
)
UPDATE inventories i
SET quantity = i.quantity + g.quantity_delta, reserved_quantity = i.reserved_quantity + g.reserved_delta,
    average_cost = CASE WHEN g.transfer_qty > 0
                        THEN round((i.average_cost * i.quantity + g.transfer_value) / (i.quantity + g.transfer_qty), 4)
                        ELSE i.average_cost END,
    version = i.version + 1, updated_at = now()
FROM grouped g CROSS JOIN rag_actor a
WHERE (i.business_id, i.warehouse_id, i.product_id) = (a.business_id, g.warehouse_id, g.product_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM inventories JOIN rag_actor USING (business_id)
    WHERE quantity < 0 OR reserved_quantity > quantity
  ) THEN
    RAISE EXCEPTION 'Demo inventory would be overdrawn';
  END IF;
END $$;

INSERT INTO cashbook_entries (business_id, branch_id, created_by, code, type, category, amount, method,
                              status, occurred_at, note, idempotency_key, created_at)
SELECT a.business_id, b.id, a.user_id, 'RAG-X-TC-' || lpad(g.n::text, 5, '0'),
       CASE WHEN g.n % 5 = 4 THEN 'INCOME' ELSE 'EXPENSE' END::cashbook_type,
       (ARRAY['Vật tư đóng gói', 'Vận hành điểm bán', 'Phí vận chuyển', 'Bảo trì', 'Thu khác'])[g.n % 5 + 1],
       15000 + g.n % 35 * 5000, CASE WHEN g.n % 7 = 0 THEN 'BANK_TRANSFER' ELSE 'CASH' END::payment_method,
       CASE WHEN g.n % 17 = 0 THEN 'DRAFT' ELSE 'POSTED' END::cashbook_status,
       d.at, 'Phiếu thu chi giả lập', 'RAG-X-TC-' || g.n, d.at
FROM rag_actor a CROSS JOIN generate_series(1, 540) AS g(n) JOIN rag_branches b ON b.n = ((g.n - 1) / 3) % 2 + 1
CROSS JOIN LATERAL (
  SELECT least(now(), (current_date - g.n % 100 + time '15:00')::timestamptz) AS at
) d;

CREATE TEMP TABLE rag_supplier_payments ON COMMIT DROP AS
SELECT row_number() OVER (ORDER BY s.code)::int AS n, s.id AS supplier_id, gen_random_uuid() AS id,
       sum(l.amount) AS balance
FROM rag_actor a
JOIN suppliers s ON s.business_id = a.business_id
JOIN supplier_ledger_entries l ON (l.business_id, l.supplier_id) = (s.business_id, s.id)
GROUP BY s.id HAVING sum(l.amount) >= 1500000
ORDER BY s.code LIMIT 100;

INSERT INTO supplier_ledger_entries (id, business_id, supplier_id, created_by, type, amount, balance_after,
                                     reference_type, idempotency_key, note, created_at)
SELECT p.id, a.business_id, p.supplier_id, a.user_id, 'PAYMENT', -(100000 + p.n * 10000),
       p.balance - (100000 + p.n * 10000), 'SUPPLIER_PAYMENT', 'RAG-X-TTNCC-' || p.n,
       'Thanh toán công nợ giả lập', now()
FROM rag_actor a CROSS JOIN rag_supplier_payments p;

INSERT INTO cashbook_entries (business_id, branch_id, warehouse_id, created_by, code, type, category,
                              amount, method, status, reference_type, reference_id, idempotency_key, note)
SELECT a.business_id, CASE WHEN p.n % 3 = 0 THEN b.id END, CASE WHEN p.n % 3 = 1 THEN w.id END,
       a.user_id, 'RAG-X-TTNCC-' || lpad(p.n::text, 4, '0'), 'EXPENSE', 'supplier_payment',
       100000 + p.n * 10000, 'CASH', 'POSTED', 'SUPPLIER_PAYMENT', p.id,
       'RAG-X-TTNCC-' || p.n, 'Chi thanh toán nhà cung cấp mẫu'
FROM rag_actor a CROSS JOIN rag_supplier_payments p
JOIN rag_branches b ON b.n = p.n % 2 + 1
JOIN rag_warehouses w ON w.n = p.n % 2 + 1;

WITH cash_events AS (
  SELECT branch_id, payment_date::date AS date, amount
  FROM payments JOIN rag_actor USING (business_id)
  WHERE method = 'CASH' AND status IN ('COMPLETED', 'CANCELLED')
  UNION ALL
  SELECT o.branch_id, r.refunded_at::date, -r.amount
  FROM refunds r JOIN rag_actor USING (business_id)
  JOIN orders o ON o.business_id = r.business_id AND o.id = r.order_id
  WHERE r.method = 'CASH' AND r.status = 'COMPLETED'
  UNION ALL
  SELECT branch_id, occurred_at::date, CASE WHEN type = 'INCOME' THEN amount ELSE -amount END
  FROM cashbook_entries JOIN rag_actor USING (business_id)
  WHERE warehouse_id IS NULL AND method = 'CASH' AND status = 'POSTED'
), daily AS (
  SELECT branch_id, date, sum(amount) AS net FROM cash_events GROUP BY branch_id, date
), periods AS (
  SELECT b.id AS branch_id, b.n, current_date - day AS date, day, 3000000 + coalesce(d.net, 0) AS system
  FROM rag_branches b CROSS JOIN generate_series(0, 49) AS day
  LEFT JOIN daily d ON d.branch_id = b.id AND d.date = current_date - day
)
INSERT INTO cash_settlements (business_id, branch_id, user_id, code, settlement_date, period_start, period_end,
                              opening_cash, system_cash, actual_cash, status, closed_at, note, created_at)
SELECT a.business_id, p.branch_id, a.user_id, 'RAG-X-KET-' || p.n || '-' || to_char(p.date, 'YYYYMMDD'),
       p.date, p.date, p.date + 1, 3000000, p.system,
       CASE WHEN p.day > 0 THEN p.system + CASE WHEN p.day % 13 = 0 THEN -20000 ELSE 0 END END,
       CASE WHEN p.day = 0 THEN 'OPEN' ELSE 'CLOSED' END::settlement_status,
       CASE WHEN p.day > 0 THEN p.date + 1 END, 'Đối soát két giả lập', p.date
FROM rag_actor a CROSS JOIN periods p;

INSERT INTO support_tickets (business_id, created_by_id, title, priority, description, status, created_at, updated_at)
SELECT a.business_id, a.user_id,
       '[Demo] ' || (ARRAY['Kiểm tra vận đơn', 'Đối soát hóa đơn', 'Hỗ trợ phiếu nhập',
                           'Sai số kiểm kho', 'Điều chỉnh thông tin khách hàng'])[n % 5 + 1] || ' ' || n,
       (ARRAY['LOW', 'MEDIUM', 'HIGH'])[n % 3 + 1], 'Phản ánh giả lập từ tài khoản thử nghiệm.',
       CASE WHEN n % 4 < 2 THEN 'OPEN' WHEN n % 4 = 2 THEN 'IN_PROGRESS' ELSE 'RESOLVED' END,
       now() - n % 45 * interval '1 day', now() - n % 45 * interval '1 day'
FROM rag_actor a CROSS JOIN generate_series(1, 72) AS n;

-- Each source is a self-contained PDF with the actual seeded receipt lines and a matching SHA-256.
CREATE FUNCTION pg_temp.rag_receipt_pdf(heading text, lines text[]) RETURNS bytea LANGUAGE plpgsql AS $$
DECLARE
  document text := E'%PDF-1.4\n';
  commands text := 'BT /F1 10 Tf 44 789 Td (' || heading || ') Tj';
  line text;
  objects text[];
  offsets int[] := ARRAY[]::int[];
  idx int;
  xref int;
BEGIN
  FOREACH line IN ARRAY lines LOOP
    commands := commands || ' 0 -19 Td (' || line || ') Tj';
  END LOOP;
  commands := commands || E' ET\n';
  objects := ARRAY[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' || octet_length(commands) || E' >>\nstream\n' || commands || 'endstream'
  ];
  FOR idx IN 1..array_length(objects, 1) LOOP
    offsets := array_append(offsets, octet_length(document));
    document := document || idx || E' 0 obj\n' || objects[idx] || E'\nendobj\n';
  END LOOP;
  xref := octet_length(document);
  document := document || E'xref\n0 6\n0000000000 65535 f \n';
  FOREACH idx IN ARRAY offsets LOOP
    document := document || lpad(idx::text, 10, '0') || E' 00000 n \n';
  END LOOP;
  RETURN convert_to(document || E'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' || xref || E'\n%%EOF\n', 'UTF8');
END $$;

WITH receipts AS (
  SELECT p.id, p.business_id, p.supplier_id, p.warehouse_id, p.code, p.purchase_date, p.received_amount,
         a.user_id, s.code AS supplier_code
  FROM purchases p JOIN rag_actor a USING (business_id)
  JOIN suppliers s ON (s.business_id, s.id) = (p.business_id, p.supplier_id)
  WHERE p.status = 'COMPLETED' AND p.code ~ '^RAG-PN-[0-9]{5}$'
    AND NOT EXISTS (SELECT 1 FROM purchase_invoice_scans i WHERE i.business_id = p.business_id AND i.purchase_id = p.id)
  ORDER BY p.purchase_date DESC, p.code LIMIT 60
), sources AS (
  SELECT r.*,
         pg_temp.rag_receipt_pdf(
           'DEMO PURCHASE INVOICE - ' || r.code,
           ARRAY['Supplier: ' || r.supplier_code || '   Date: ' || r.purchase_date,
                 'SKU                 Received qty     Unit price'] || d.pdf_lines ||
           ARRAY['Received total: ' || r.received_amount || ' VND', 'Fictional document for local testing']
         ) AS source, d.items
  FROM receipts r
  JOIN LATERAL (
    SELECT array_agg(format('%s                 %s                 %s', p.code, i.received_quantity, i.unit_price)
                     ORDER BY p.code, i.id) AS pdf_lines,
           jsonb_agg(jsonb_build_object('productId', p.id, 'sku', p.code, 'name', p.name,
                                       'quantity', i.received_quantity, 'unitPrice', i.unit_price)
                     ORDER BY p.code, i.id) AS items
    FROM purchase_items i JOIN products p ON (p.business_id, p.id) = (i.business_id, i.product_id)
    WHERE i.business_id = r.business_id AND i.purchase_id = r.id
  ) d ON true
)
INSERT INTO purchase_invoice_scans (business_id, supplier_id, warehouse_id, uploaded_by, purchase_id,
                                   file_name, content_type, file_hash, source, extraction)
SELECT business_id, supplier_id, warehouse_id, user_id, id, code || '-demo.pdf', 'application/pdf',
       encode(sha256(source), 'hex'), source,
       jsonb_build_object('demo', true, 'invoiceNumber', code, 'invoiceDate', purchase_date, 'totalAmount', received_amount,
                          'currency', 'VND', 'items', items)
FROM sources;

DO $$
BEGIN
  IF (SELECT count(*) FROM rag_lines) <> 21600
     OR (SELECT count(*) FROM rag_transfers) <> 240
     OR (SELECT count(*) FROM rag_adjustments) <> 96
     OR (SELECT count(*) FROM rag_supplier_payments) <> 100 THEN
    RAISE EXCEPTION 'Demo data coverage is incomplete';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM rag_actor a CROSS JOIN rag_orders o
    JOIN orders d ON d.id = o.id AND d.business_id = a.business_id
    LEFT JOIN payments p ON p.order_id = d.id AND p.business_id = a.business_id
    LEFT JOIN invoices i ON i.order_id = d.id AND i.business_id = a.business_id
    WHERE o.status = 'COMPLETED'
      AND (p.amount IS DISTINCT FROM d.total_amount OR i.total_amount IS DISTINCT FROM d.total_amount)
  ) THEN
    RAISE EXCEPTION 'A demo sale does not reconcile with payment and invoice';
  END IF;
END $$;
