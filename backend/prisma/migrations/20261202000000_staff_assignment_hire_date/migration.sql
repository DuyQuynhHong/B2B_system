BEGIN;

UPDATE users
SET hire_date = created_at::date
WHERE hire_date IS NULL;

ALTER TABLE users
  ALTER COLUMN hire_date SET DEFAULT CURRENT_DATE,
  ALTER COLUMN hire_date SET NOT NULL;

UPDATE users AS employee
SET branch_id = NULL, warehouse_id = NULL, updated_at = now()
FROM roles AS role
WHERE role.business_id = employee.business_id
  AND role.id = employee.role_id
  AND role.code = 'MANAGER'
  AND employee.managed_branch_id IS NULL
  AND employee.managed_warehouse_id IS NULL
  AND (employee.branch_id IS NOT NULL OR employee.warehouse_id IS NOT NULL);

UPDATE users AS employee
SET branch_id = warehouse.branch_id, updated_at = now()
FROM warehouses AS warehouse
WHERE warehouse.business_id = employee.business_id
  AND warehouse.id = employee.warehouse_id
  AND warehouse.branch_id IS NOT NULL
  AND employee.branch_id IS NULL
  AND employee.managed_branch_id IS NULL
  AND employee.managed_warehouse_id IS NULL;

COMMIT;
