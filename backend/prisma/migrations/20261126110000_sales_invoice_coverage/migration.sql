UPDATE invoices AS invoice
SET buyer_snapshot = '{"code":"KH_VANGLAI","name":"Khách vãng lai","gender":"OTHER"}'::jsonb
FROM orders AS sale
WHERE sale.business_id = invoice.business_id AND sale.id = invoice.order_id
  AND sale.channel = 'POS' AND sale.customer_id IS NULL;

UPDATE invoices AS invoice
SET status = 'ISSUED', issued_at = COALESCE(sale.completed_at, invoice.created_at)
FROM orders AS sale
WHERE sale.business_id = invoice.business_id AND sale.id = invoice.order_id
  AND sale.channel = 'POS' AND sale.status = 'COMPLETED' AND invoice.status = 'DRAFT';

INSERT INTO invoices (
  business_id, order_id, invoice_no, invoice_date, subtotal, discount_amount, tax_amount,
  total_amount, shipping_fee, status, seller_snapshot, buyer_snapshot, items_snapshot, issued_at, created_at
)
SELECT sale.business_id, sale.id, 'HD_' || UPPER(REPLACE(sale.id::text, '-', '')),
  (COALESCE(sale.completed_at, sale.order_date) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
  sale.subtotal, sale.discount_amount + sale.promotion_discount_amount, sale.tax_amount,
  sale.total_amount, sale.shipping_fee,
  CASE WHEN sale.channel = 'POS' AND sale.status = 'COMPLETED'
    THEN 'ISSUED'::invoice_status ELSE 'DRAFT'::invoice_status END,
  jsonb_build_object('id', business.id, 'name', business.name),
  CASE WHEN customer.id IS NULL THEN '{"code":"KH_VANGLAI","name":"Khách vãng lai","gender":"OTHER"}'::jsonb
    ELSE jsonb_build_object('id', customer.id, 'code', customer.code, 'name', customer.name, 'phone', customer.phone, 'gender', customer.gender) END,
  COALESCE(items.snapshot, '[]'::jsonb),
  CASE WHEN sale.channel = 'POS' AND sale.status = 'COMPLETED' THEN COALESCE(sale.completed_at, sale.order_date) END,
  COALESCE(sale.completed_at, sale.order_date)
FROM orders AS sale
JOIN businesses AS business ON business.id = sale.business_id
LEFT JOIN customers AS customer ON customer.business_id = sale.business_id AND customer.id = sale.customer_id
LEFT JOIN LATERAL (
  SELECT jsonb_agg(jsonb_build_object(
    'id', line.id, 'itemCode', line.item_code, 'itemName', line.item_name, 'quantity', line.quantity::text,
    'unitPrice', line.unit_price::text, 'discountAmount', line.discount_amount::text, 'lineTotal', line.line_total::text
  ) ORDER BY line.created_at, line.id) AS snapshot
  FROM order_items AS line
  WHERE line.business_id = sale.business_id AND line.order_id = sale.id
) AS items ON true
WHERE sale.status NOT IN ('DRAFT', 'CANCELLED')
  AND NOT EXISTS (SELECT 1 FROM invoices WHERE business_id = sale.business_id AND order_id = sale.id)
ON CONFLICT (business_id, order_id) DO NOTHING;
