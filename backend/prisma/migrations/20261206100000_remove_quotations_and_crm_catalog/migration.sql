BEGIN;

DROP TABLE quotation_items;
DROP TABLE quotations;
DROP TABLE customer_group_members;
DROP TABLE crm_catalog_entries;

DROP TYPE quotation_status;
DROP TYPE crm_catalog_kind;

COMMIT;
