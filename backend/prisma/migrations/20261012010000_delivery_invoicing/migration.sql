-- V1 invoices are issued for a delivered batch, and payments are allocated
-- to individual invoices. Existing financial rows cannot be mapped safely
-- without a business decision, so stop instead of discarding their links.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM invoices)
     OR EXISTS (SELECT 1 FROM invoice_items)
     OR EXISTS (SELECT 1 FROM payments)
     OR EXISTS (SELECT 1 FROM payment_allocations) THEN
    RAISE EXCEPTION 'Delivery invoicing migration requires manual mapping of existing invoices, invoice_items and payments';
  END IF;
END $$;

ALTER TABLE sales_orders
  ADD COLUMN quotation_id uuid REFERENCES quotations(id) ON DELETE SET NULL;
CREATE INDEX idx_sales_orders_quotation_id ON sales_orders(quotation_id);

ALTER TABLE quotations
  ADD COLUMN rejection_reason text;

ALTER TABLE deliveries
  ADD COLUMN delivered_at timestamptz,
  ADD COLUMN failure_reason text,
  ADD COLUMN cancel_reason text;

ALTER TABLE stock_reservations
  ADD COLUMN release_reason text;

ALTER TABLE invoices
  ADD COLUMN delivery_id uuid NOT NULL REFERENCES deliveries(id) ON DELETE RESTRICT,
  ADD COLUMN void_reason text;
CREATE INDEX idx_invoices_delivery_id ON invoices(delivery_id);
-- VOID invoices are retained for audit; only one non-VOID invoice may exist
-- for a delivery. A voided invoice can be replaced with a new invoice.
CREATE UNIQUE INDEX invoices_one_active_per_delivery_idx
  ON invoices(delivery_id) WHERE status <> 'VOID'::invoice_status;

ALTER TABLE invoice_items
  ADD COLUMN delivery_item_id uuid NOT NULL REFERENCES delivery_items(id) ON DELETE RESTRICT,
  ADD CONSTRAINT invoice_items_invoice_id_delivery_item_id_key
    UNIQUE (invoice_id, delivery_item_id);
CREATE INDEX idx_invoice_items_delivery_item_id ON invoice_items(delivery_item_id);

ALTER TABLE payment_allocations
  DROP CONSTRAINT payment_allocations_payment_id_sales_order_id_key,
  DROP COLUMN sales_order_id,
  ADD COLUMN invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  ADD CONSTRAINT payment_allocations_payment_id_invoice_id_key
    UNIQUE (payment_id, invoice_id);
CREATE INDEX idx_payment_allocations_invoice_id ON payment_allocations(invoice_id);

COMMIT;
