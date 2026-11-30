ALTER TABLE orders
  ADD COLUMN responsible_id uuid,
  ADD COLUMN seller_id uuid,
  ADD CONSTRAINT orders_responsible_fkey FOREIGN KEY (business_id, responsible_id)
    REFERENCES users (business_id, id),
  ADD CONSTRAINT orders_seller_fkey FOREIGN KEY (business_id, seller_id)
    REFERENCES users (business_id, id);

CREATE INDEX orders_responsible_idx ON orders (business_id, responsible_id);
CREATE INDEX orders_seller_idx ON orders (business_id, seller_id);
