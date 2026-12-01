ALTER TABLE customers
  ADD COLUMN home_branch_id uuid,
  ADD CONSTRAINT customers_home_branch_fkey
    FOREIGN KEY (business_id, home_branch_id) REFERENCES branches (business_id, id);

CREATE INDEX customers_home_branch_idx ON customers (business_id, home_branch_id);
