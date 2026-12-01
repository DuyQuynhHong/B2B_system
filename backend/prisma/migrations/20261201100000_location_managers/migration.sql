ALTER TABLE users
  ADD COLUMN managed_branch_id uuid,
  ADD COLUMN managed_warehouse_id uuid,
  ADD CONSTRAINT users_one_managed_location_check
    CHECK (num_nonnulls(managed_branch_id, managed_warehouse_id) <= 1),
  ADD CONSTRAINT users_managed_branch_fkey
    FOREIGN KEY (business_id, managed_branch_id) REFERENCES branches (business_id, id),
  ADD CONSTRAINT users_managed_warehouse_fkey
    FOREIGN KEY (business_id, managed_warehouse_id) REFERENCES warehouses (business_id, id);

CREATE UNIQUE INDEX users_managed_branch_key ON users (business_id, managed_branch_id);
CREATE UNIQUE INDEX users_managed_warehouse_key ON users (business_id, managed_warehouse_id);
