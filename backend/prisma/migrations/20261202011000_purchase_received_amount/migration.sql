ALTER TABLE "purchases" ADD COLUMN "received_amount" DECIMAL(20, 4);

UPDATE "purchases" AS p
SET "received_amount" = l.amount
FROM (
    SELECT business_id, supplier_id, reference_id, SUM(amount) AS amount
    FROM "supplier_ledger_entries"
    WHERE type = 'PURCHASE' AND reference_type = 'PURCHASE'
    GROUP BY business_id, supplier_id, reference_id
) AS l
WHERE p.status = 'COMPLETED'
  AND p.business_id = l.business_id
  AND p.supplier_id = l.supplier_id
  AND p.id = l.reference_id;
