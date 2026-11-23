ALTER TYPE purchase_status ADD VALUE IF NOT EXISTS 'IN_TRANSIT' AFTER 'CONFIRMED';

UPDATE purchases SET status = 'IN_TRANSIT' WHERE status = 'CONFIRMED';

ALTER TABLE purchase_items
ADD COLUMN received_quantity NUMERIC(20, 3);

ALTER TABLE purchase_items
ADD COLUMN note TEXT;

CREATE TABLE supplier_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  supplier_id UUID NOT NULL,
  created_by UUID NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('OPENING', 'PURCHASE', 'PAYMENT')),
  amount NUMERIC(20, 4) NOT NULL,
  balance_after NUMERIC(20, 4) NOT NULL,
  reference_type VARCHAR(50),
  reference_id UUID,
  idempotency_key VARCHAR(200),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT supplier_ledger_entries_business_id_fkey
    FOREIGN KEY (business_id) REFERENCES businesses(id) ON UPDATE NO ACTION,
  CONSTRAINT supplier_ledger_entries_supplier_fkey
    FOREIGN KEY (business_id, supplier_id) REFERENCES suppliers(business_id, id) ON DELETE NO ACTION,
  CONSTRAINT supplier_ledger_entries_user_fkey
    FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id) ON DELETE NO ACTION,
  CONSTRAINT supplier_ledger_entries_business_id_id_key UNIQUE (business_id, id),
  CONSTRAINT supplier_ledger_entries_idempotency_key UNIQUE (business_id, idempotency_key)
);

CREATE INDEX supplier_ledger_entries_supplier_date_idx
  ON supplier_ledger_entries (business_id, supplier_id, created_at DESC, id DESC);
CREATE INDEX supplier_ledger_entries_reference_idx
  ON supplier_ledger_entries (business_id, reference_type, reference_id);

WITH completed_purchases AS (
  SELECT
    id,
    business_id,
    supplier_id,
    created_by,
    code,
    total_amount,
    COALESCE(completed_at, updated_at) AS occurred_at,
    SUM(total_amount) OVER (
      PARTITION BY business_id, supplier_id
      ORDER BY COALESCE(completed_at, updated_at), id
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS balance_after
  FROM purchases
  WHERE status = 'COMPLETED'
)
INSERT INTO supplier_ledger_entries (
  business_id,
  supplier_id,
  created_by,
  type,
  amount,
  balance_after,
  reference_type,
  reference_id,
  idempotency_key,
  note,
  created_at
)
SELECT
  business_id,
  supplier_id,
  created_by,
  'PURCHASE',
  total_amount,
  balance_after,
  'PURCHASE',
  id,
  'purchase:' || id::text,
  'Migrate completed purchase ' || code,
  occurred_at
FROM completed_purchases;
