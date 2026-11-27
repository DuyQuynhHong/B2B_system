CREATE TABLE pos_payos_merchant (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_id uuid NOT NULL UNIQUE REFERENCES businesses (id) ON DELETE RESTRICT
);

WITH previous_merchants AS (
  SELECT DISTINCT business_id FROM pos_payos_checkouts
)
INSERT INTO pos_payos_merchant (business_id)
SELECT business_id FROM previous_merchants
WHERE (SELECT count(*) FROM previous_merchants) = 1;
