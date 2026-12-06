WITH confirmed_branch AS (
  SELECT business_id, customer_id, (array_agg(DISTINCT branch_id))[1] AS branch_id
  FROM orders
  WHERE customer_id IS NOT NULL AND status NOT IN ('DRAFT', 'CANCELLED')
  GROUP BY business_id, customer_id
  HAVING count(DISTINCT branch_id) = 1
)
UPDATE customers AS customer
SET home_branch_id = confirmed_branch.branch_id
FROM confirmed_branch
WHERE customer.business_id = confirmed_branch.business_id
  AND customer.id = confirmed_branch.customer_id
  AND customer.home_branch_id IS NULL
  AND customer.code <> 'KH_VANGLAI';
