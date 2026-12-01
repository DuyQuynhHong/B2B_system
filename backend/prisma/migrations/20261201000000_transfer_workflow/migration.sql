ALTER TYPE transfer_status ADD VALUE 'PREPARING' AFTER 'DRAFT';
ALTER TYPE transfer_status ADD VALUE 'CONFIRMED' AFTER 'PREPARING';

CREATE TYPE transfer_kind AS ENUM ('OUTBOUND', 'RETURN');

ALTER TABLE stock_transfers
  ADD COLUMN kind transfer_kind NOT NULL DEFAULT 'OUTBOUND',
  ADD COLUMN return_of_id uuid,
  ADD CONSTRAINT stock_transfers_return_parent_fkey
    FOREIGN KEY (business_id, return_of_id) REFERENCES stock_transfers (business_id, id),
  ADD CONSTRAINT stock_transfers_return_kind_check
    CHECK ((kind = 'RETURN') = (return_of_id IS NOT NULL) AND return_of_id IS DISTINCT FROM id);

CREATE UNIQUE INDEX stock_transfers_business_id_return_of_id_key
  ON stock_transfers (business_id, return_of_id);

ALTER TABLE stock_transfer_items
  ADD COLUMN requested_unit_cost numeric(20, 4),
  ADD CONSTRAINT stock_transfer_items_requested_unit_cost_check
    CHECK (requested_unit_cost IS NULL OR (requested_unit_cost > 0 AND requested_unit_cost = trunc(requested_unit_cost)));
