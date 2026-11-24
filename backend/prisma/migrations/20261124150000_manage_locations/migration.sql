ALTER TABLE warehouses
  ADD COLUMN phone varchar(30),
  ADD COLUMN email varchar(254),
  ADD COLUMN is_damaged_warehouse boolean NOT NULL DEFAULT false,
  ADD COLUMN default_damaged_warehouse_id uuid,
  ADD CONSTRAINT warehouses_damaged_warehouse_fkey
    FOREIGN KEY (business_id, default_damaged_warehouse_id) REFERENCES warehouses (business_id, id)
    ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT warehouses_damaged_warehouse_not_self
    CHECK (default_damaged_warehouse_id IS DISTINCT FROM id);

ALTER TABLE branches
  ADD COLUMN email varchar(254),
  ADD COLUMN default_damaged_warehouse_id uuid,
  ADD CONSTRAINT branches_damaged_warehouse_fkey
    FOREIGN KEY (business_id, default_damaged_warehouse_id) REFERENCES warehouses (business_id, id)
    ON DELETE NO ACTION ON UPDATE NO ACTION;
