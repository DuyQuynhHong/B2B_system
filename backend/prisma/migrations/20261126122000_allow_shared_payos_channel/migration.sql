BEGIN;

ALTER TABLE pos_payos_merchant
  DROP COLUMN id,
  DROP CONSTRAINT pos_payos_merchant_business_id_key;

ALTER TABLE pos_payos_merchant ADD PRIMARY KEY (business_id);

COMMIT;
