WITH posted_receipts AS (
  SELECT business_id, supplier_id, reference_id, SUM(amount) AS amount
  FROM supplier_ledger_entries
  WHERE type = 'PURCHASE' AND reference_type = 'PURCHASE'
  GROUP BY business_id, supplier_id, reference_id
)
UPDATE purchases AS purchase
SET received_amount = posted_receipts.amount
FROM posted_receipts
WHERE purchase.status = 'COMPLETED'
  AND purchase.received_amount IS NULL
  AND purchase.business_id = posted_receipts.business_id
  AND purchase.supplier_id = posted_receipts.supplier_id
  AND purchase.id = posted_receipts.reference_id;
