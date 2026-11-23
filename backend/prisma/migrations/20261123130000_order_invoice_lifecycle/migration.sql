ALTER TABLE invoices
  ADD COLUMN shipping_fee numeric(20, 4) NOT NULL DEFAULT 0;

DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  WHERE con.conrelid = 'orders'::regclass
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%total_amount%subtotal%'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE orders DROP CONSTRAINT %I', constraint_name);
  END IF;

  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  WHERE con.conrelid = 'invoices'::regclass
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%total_amount%subtotal%'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE invoices DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE orders
  ADD CONSTRAINT orders_total_with_shipping_check
  CHECK (total_amount = subtotal - discount_amount - promotion_discount_amount + tax_amount + shipping_fee);

ALTER TABLE invoices
  ADD CONSTRAINT invoices_total_with_shipping_check
  CHECK (total_amount = subtotal - discount_amount + tax_amount + shipping_fee);

INSERT INTO invoices (
  business_id, order_id, invoice_no, invoice_date, subtotal, discount_amount,
  tax_amount, total_amount, shipping_fee, seller_snapshot, buyer_snapshot, items_snapshot,
  created_at
)
SELECT
  orders.business_id,
  orders.id,
  orders.code,
  orders.order_date::date,
  orders.subtotal,
  orders.discount_amount + orders.promotion_discount_amount,
  orders.tax_amount,
  orders.total_amount,
  orders.shipping_fee,
  to_jsonb(businesses),
  COALESCE(to_jsonb(customers), '{"name":"Retail customer"}'::jsonb),
  COALESCE(
    (SELECT jsonb_agg(to_jsonb(order_items) ORDER BY order_items.created_at)
     FROM order_items WHERE order_items.business_id = orders.business_id
       AND order_items.order_id = orders.id),
    '[]'::jsonb
  ),
  orders.created_at
FROM orders
JOIN businesses ON businesses.id = orders.business_id
LEFT JOIN customers ON customers.business_id = orders.business_id
  AND customers.id = orders.customer_id
WHERE orders.status NOT IN ('DRAFT', 'CANCELLED')
  AND NOT EXISTS (
    SELECT 1 FROM invoices
    WHERE invoices.business_id = orders.business_id AND invoices.order_id = orders.id
  )
ON CONFLICT (business_id, order_id) DO NOTHING;
