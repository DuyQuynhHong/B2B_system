CREATE TEMP TABLE demo_actor ON COMMIT DROP AS
SELECT id AS user_id, business_id
FROM users WHERE username = 'ragdemo';

INSERT INTO branches (business_id, code, name)
SELECT business_id, 'RAG-CN-' || n, 'Chi nhánh demo ' || n
FROM demo_actor CROSS JOIN generate_series(1, 12) AS n;

INSERT INTO warehouses (business_id, code, name)
SELECT business_id, 'RAG-KHO-' || n, 'Kho trung tâm demo ' || n
FROM demo_actor CROSS JOIN generate_series(1, 6) AS n;

CREATE TEMP TABLE demo_locations ON COMMIT DROP AS
SELECT row_number() OVER (ORDER BY w.code) AS n, w.id
FROM warehouses w JOIN demo_actor a USING (business_id)
WHERE w.code LIKE 'RAG-KHO-%'
   OR w.branch_id IN (SELECT id FROM branches WHERE code LIKE 'RAG-CN-%');

CREATE TEMP TABLE demo_suppliers ON COMMIT DROP AS
SELECT n, gen_random_uuid() AS id, 'RAG-NCC-' || lpad(n::text, 3, '0') AS code
FROM generate_series(1, 120) AS n;

INSERT INTO suppliers (id, business_id, code, name)
SELECT s.id, a.business_id, s.code, 'Nhà cung cấp demo ' || s.n
FROM demo_actor a CROSS JOIN demo_suppliers s;

CREATE TEMP TABLE demo_catalog ON COMMIT DROP AS
SELECT n, gen_random_uuid() AS id,
       'RAG-' || lpad(n::text, 5, '0') AS sku,
       format('%s %s %s', family, label, size) AS name,
       format('%s %s %s', label, family, size) AS alias,
       unit, 2500 + (n % 230) * 500 AS price
FROM generate_series(1, 24000) AS n
CROSS JOIN LATERAL (
  SELECT
    (ARRAY['Nước suối','Trà xanh','Cà phê','Sữa tươi','Nước cam','Bánh gạo',
           'Mì gói','Bột giặt','Dầu ăn','Nước mắm','Sốt cà chua','Yến mạch'])[((n - 1) / 10) % 12 + 1] AS family,
    'Nhãn ' || lpad((((n - 1) / 120) + 1)::text, 3, '0') AS label,
    (ARRAY['250','330','500','750','1000'])[((n - 1) / 2) % 5 + 1] ||
      CASE WHEN ((n - 1) / 10) % 12 IN (5,6,7,11) THEN 'g' ELSE 'ml' END ||
      CASE WHEN n % 2 = 0 THEN ' lốc 6' ELSE ' lẻ' END AS size,
    CASE WHEN n % 2 = 0 THEN 'lốc' ELSE 'cái' END AS unit
) AS variant;

CREATE UNIQUE INDEX ON demo_catalog (n);
CREATE UNIQUE INDEX ON demo_suppliers (n);
CREATE UNIQUE INDEX ON demo_locations (n);

INSERT INTO products (id, business_id, code, sku, name, unit, purchase_price, selling_price)
SELECT c.id, a.business_id, c.sku, c.sku, c.name, c.unit, c.price, c.price * 1.4
FROM demo_actor a CROSS JOIN demo_catalog c;

CREATE TEMP TABLE demo_receipts ON COMMIT DROP AS
SELECT g.n, gen_random_uuid() AS id,
       s.id AS supplier_id, w.id AS warehouse_id,
       'RAG-PN-' || lpad(g.n::text, 5, '0') AS code,
       CURRENT_DATE - (421 - g.n * 420 / 18000) AS purchase_date,
       CASE WHEN g.n <= 17000 THEN 'COMPLETED'
            WHEN g.n <= 17500 THEN 'IN_TRANSIT' ELSE 'DRAFT' END::purchase_status AS status,
       s.n AS supplier_number
FROM generate_series(1, 18000) AS g(n)
JOIN demo_suppliers s ON s.n = (g.n - 1) % 120 + 1
JOIN demo_locations w ON w.n = ((g.n - 1) / 120 + g.n) % 18 + 1;

CREATE TEMP TABLE demo_lines ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, p.id AS purchase_id, p.warehouse_id, p.status,
       p.purchase_date, c.id AS product_id,
       12 + (p.n + line) % 45 AS quantity,
       CASE WHEN p.status = 'COMPLETED'
         THEN 12 + (p.n + line) % 45 - CASE WHEN (p.n + line) % 19 = 0 THEN 2 ELSE 0 END
       END AS received_quantity,
       c.price + (p.n % 5) * 100 AS unit_price
FROM demo_receipts p
CROSS JOIN generate_series(1, 12) AS line
JOIN demo_catalog c
  ON c.n = ((p.supplier_number - 1) * 200 + ((p.n / 120) * 13 + line * 7) % 200) % 24000 + 1;

INSERT INTO purchases (
  id, business_id, supplier_id, warehouse_id, created_by, code, purchase_date, status,
  subtotal, total_amount, received_amount, completed_at, note, created_at
)
SELECT p.id, a.business_id, p.supplier_id, p.warehouse_id, a.user_id, p.code, p.purchase_date,
       p.status, t.ordered, t.ordered, t.received,
       CASE WHEN p.status = 'COMPLETED' THEN p.purchase_date + time '11:00' END,
       'Dữ liệu giả lập kiểm thử RAG', p.purchase_date + time '09:00'
FROM demo_actor a CROSS JOIN demo_receipts p
JOIN (
  SELECT purchase_id, SUM(quantity * unit_price) AS ordered,
         SUM(received_quantity * unit_price) AS received
  FROM demo_lines GROUP BY purchase_id
) t ON t.purchase_id = p.id;

INSERT INTO purchase_items (
  id, business_id, purchase_id, product_id, quantity, received_quantity, unit_price, line_total
)
SELECT l.id, a.business_id, l.purchase_id, l.product_id, l.quantity, l.received_quantity,
       l.unit_price, l.quantity * l.unit_price
FROM demo_actor a CROSS JOIN demo_lines l;

INSERT INTO inventories (business_id, warehouse_id, product_id, quantity, average_cost, reorder_level)
SELECT a.business_id, l.warehouse_id, l.product_id, SUM(l.received_quantity),
       ROUND(SUM(l.received_quantity * l.unit_price)::numeric / SUM(l.received_quantity), 4), 25
FROM demo_actor a CROSS JOIN demo_lines l
WHERE l.status = 'COMPLETED'
GROUP BY a.business_id, l.warehouse_id, l.product_id;

INSERT INTO inventory_transactions (
  business_id, warehouse_id, product_id, created_by, type, quantity,
  reference_type, reference_id, reference_item_id, operation_key, created_at
)
SELECT a.business_id, l.warehouse_id, l.product_id, a.user_id, 'PURCHASE_IN', l.received_quantity,
       'PURCHASE', l.purchase_id, l.id, 'rag:purchase:' || l.id, l.purchase_date + time '11:00'
FROM demo_actor a CROSS JOIN demo_lines l WHERE l.status = 'COMPLETED';

INSERT INTO supplier_ledger_entries (
  business_id, supplier_id, created_by, type, amount, balance_after, reference_type,
  reference_id, idempotency_key, created_at
)
SELECT p.business_id, p.supplier_id, p.created_by, 'PURCHASE', p.received_amount,
       SUM(p.received_amount) OVER (PARTITION BY p.supplier_id ORDER BY p.completed_at, p.code),
       'PURCHASE', p.id, 'rag:purchase:' || p.id, p.completed_at
FROM purchases p JOIN demo_actor a USING (business_id)
WHERE p.status = 'COMPLETED';
