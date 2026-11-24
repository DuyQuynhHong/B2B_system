ALTER TABLE cashbook_entries
  ALTER COLUMN branch_id DROP NOT NULL,
  ADD COLUMN warehouse_id UUID,
  ADD CONSTRAINT cashbook_entries_warehouse_fkey
    FOREIGN KEY (business_id, warehouse_id) REFERENCES warehouses(business_id, id)
    ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT cashbook_entries_source_check
    CHECK ((branch_id IS NOT NULL AND warehouse_id IS NULL)
      OR (reference_type IS NOT DISTINCT FROM 'SUPPLIER_PAYMENT'));

CREATE INDEX cashbook_entries_warehouse_idx ON cashbook_entries (business_id, warehouse_id);
