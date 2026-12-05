ALTER TABLE crm_catalog_entries
  ADD CONSTRAINT crm_catalog_entries_business_id_id_kind_key UNIQUE (business_id, id, kind);

CREATE TABLE customer_group_members (
  business_id uuid NOT NULL,
  group_id uuid NOT NULL,
  group_kind crm_catalog_kind NOT NULL DEFAULT 'CUSTOMER_GROUP',
  customer_id uuid NOT NULL,
  PRIMARY KEY (business_id, group_id, customer_id),
  CHECK (group_kind = 'CUSTOMER_GROUP'),
  FOREIGN KEY (business_id, group_id, group_kind)
    REFERENCES crm_catalog_entries(business_id, id, kind) ON DELETE CASCADE,
  FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id) ON DELETE CASCADE
);

CREATE INDEX customer_group_members_business_id_customer_id_idx ON customer_group_members (business_id, customer_id);
