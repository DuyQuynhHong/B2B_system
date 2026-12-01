BEGIN;

-- These accounts and this tenant are the fixtures from the previous demo migrations.
WITH demo_employees AS (
  SELECT employee.id, employee.business_id, employee.branch_id, employee.role_id, employee.username
  FROM users employee
  JOIN businesses business ON business.id = employee.business_id AND business.code = 'FE_DEMO_28BAAEC2'
  JOIN branches branch ON branch.business_id = employee.business_id AND branch.id = employee.branch_id
    AND branch.code = 'MAIN' AND branch.status = 'ACTIVE'
  JOIN roles role ON role.business_id = employee.business_id AND role.id = employee.role_id
    AND role.code = 'SALES' AND role.is_system
  WHERE employee.username IN ('staff03', 'staff04', 'staff05', 'staff06')
    AND employee.email = employee.username || '@example.test'
    AND employee.warehouse_id IS NULL AND employee.role_before_management_id IS NULL
    AND employee.status = 'ACTIVE'
), targets AS (
  SELECT
    employee.id,
    employee.business_id,
    CASE employee.username WHEN 'staff04' THEN warehouse.id WHEN 'staff05' THEN warehouse.id END AS warehouse_id,
    CASE WHEN employee.username IN ('staff03', 'staff06') THEN employee.branch_id END AS branch_id,
    CASE
      WHEN employee.username = 'staff03' AND NOT EXISTS (
        SELECT 1 FROM users incumbent WHERE incumbent.business_id = employee.business_id
          AND incumbent.managed_branch_id = employee.branch_id
      ) THEN roles.branch_manager
      WHEN employee.username = 'staff04' AND NOT EXISTS (
        SELECT 1 FROM users incumbent WHERE incumbent.business_id = employee.business_id
          AND incumbent.managed_warehouse_id = warehouse.id
      ) THEN roles.warehouse_manager
      WHEN employee.username = 'staff06' THEN roles.accountant
      WHEN employee.username IN ('staff04', 'staff05') THEN roles.warehouse_staff
    END AS role_id,
    roles.branch_manager,
    roles.warehouse_manager,
    roles.warehouse_staff,
    employee.role_id AS sales_role
  FROM demo_employees employee
  LEFT JOIN warehouses warehouse ON warehouse.business_id = employee.business_id AND warehouse.code = 'MAIN'
    AND warehouse.branch_id IS NULL AND NOT warehouse.is_damaged_warehouse AND warehouse.status = 'ACTIVE'
  JOIN LATERAL (
    SELECT
      (array_agg(id) FILTER (WHERE code = 'BRANCH_MANAGER'))[1] AS branch_manager,
      (array_agg(id) FILTER (WHERE code = 'WAREHOUSE_MANAGER'))[1] AS warehouse_manager,
      (array_agg(id) FILTER (WHERE code = 'WAREHOUSE'))[1] AS warehouse_staff,
      (array_agg(id) FILTER (WHERE code = 'ACCOUNTANT'))[1] AS accountant
    FROM roles WHERE business_id = employee.business_id AND is_system AND status = 'ACTIVE'
  ) roles ON true
  WHERE employee.username IN ('staff03', 'staff06') OR (warehouse.id IS NOT NULL AND roles.warehouse_staff IS NOT NULL)
), updated AS (
  UPDATE users employee
  SET
    branch_id = targets.branch_id,
    warehouse_id = targets.warehouse_id,
    role_id = targets.role_id,
    role_before_management_id = CASE targets.role_id
      WHEN targets.branch_manager THEN targets.sales_role
      WHEN targets.warehouse_manager THEN targets.warehouse_staff
    END,
    managed_branch_id = CASE WHEN targets.role_id = targets.branch_manager THEN targets.branch_id END,
    managed_warehouse_id = CASE WHEN targets.role_id = targets.warehouse_manager THEN targets.warehouse_id END,
    updated_at = now()
  FROM targets
  WHERE employee.business_id = targets.business_id AND employee.id = targets.id AND targets.role_id IS NOT NULL
  RETURNING employee.business_id, employee.id
), revoked_sessions AS (
  UPDATE auth_sessions session
  SET revoked_at = now(), updated_at = now()
  FROM updated
  WHERE session.business_id = updated.business_id AND session.user_id = updated.id AND session.revoked_at IS NULL
)
UPDATE password_reset_tokens token
SET used_at = now()
FROM updated
WHERE token.business_id = updated.business_id AND token.user_id = updated.id AND token.used_at IS NULL;

COMMIT;
