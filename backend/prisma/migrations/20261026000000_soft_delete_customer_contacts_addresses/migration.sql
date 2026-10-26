ALTER TABLE customer_contacts
ADD COLUMN deleted_at timestamptz(6);

ALTER TABLE customer_addresses
ADD COLUMN deleted_at timestamptz(6);

CREATE INDEX idx_customer_contacts_customer_deleted
ON customer_contacts (customer_id, deleted_at);

CREATE INDEX idx_customer_addresses_customer_deleted
ON customer_addresses (customer_id, deleted_at);
