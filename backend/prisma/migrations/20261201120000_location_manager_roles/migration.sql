BEGIN;

ALTER TABLE users
  ADD COLUMN role_before_management_id uuid,
  ADD CONSTRAINT users_role_before_management_fkey
    FOREIGN KEY (business_id, role_before_management_id) REFERENCES roles (business_id, id);

CREATE INDEX users_role_before_management_idx ON users (business_id, role_before_management_id);

-- Preserve any custom role that already used one of the newly reserved codes.
UPDATE roles
SET code = 'LEGACY_' || replace(id::text, '-', '')
WHERE code IN ('BRANCH_MANAGER', 'WAREHOUSE_MANAGER') AND NOT is_system;

INSERT INTO roles (business_id, code, name, is_system)
SELECT business.id, template.code, template.name, true
FROM businesses business
CROSS JOIN (
  VALUES ('BRANCH_MANAGER', 'Quản lý chi nhánh'), ('WAREHOUSE_MANAGER', 'Quản lý kho')
) template(code, name)
ON CONFLICT (business_id, code) DO NOTHING;

INSERT INTO role_permissions (business_id, role_id, permission_id)
SELECT role.business_id, role.id, permission.id
FROM roles role
JOIN permissions permission ON (
  permission.code IN (
    'branches.read', 'warehouses.read', 'brands.read', 'categories.read', 'products.read',
    'combos.read', 'inventory.read', 'inventory.export', 'inventory.write', 'data.cost.read',
    'suppliers.read'
  )
  OR permission.code ~ '^(purchases|stock-adjustments|stock-transfers)\.'
  OR (
    role.code = 'BRANCH_MANAGER'
    AND (permission.code IN ('users.read', 'customers.read') OR permission.code ~ '^(pos|orders)\.')
  )
)
WHERE role.is_system AND role.code IN ('BRANCH_MANAGER', 'WAREHOUSE_MANAGER')
ON CONFLICT DO NOTHING;

UPDATE roles
SET name = 'Nhân viên bán hàng'
WHERE is_system AND code = 'SALES' AND name = 'Nhân viên sale';

WITH promoted AS (
  UPDATE users employee
  SET role_before_management_id = employee.role_id, role_id = manager_role.id, updated_at = now()
  FROM roles manager_role
  WHERE manager_role.business_id = employee.business_id
    AND manager_role.is_system
    AND CASE manager_role.code
      WHEN 'BRANCH_MANAGER' THEN employee.managed_branch_id IS NOT NULL
      WHEN 'WAREHOUSE_MANAGER' THEN employee.managed_warehouse_id IS NOT NULL
      ELSE false
    END
  RETURNING employee.business_id, employee.id
), revoked_sessions AS (
  UPDATE auth_sessions session
  SET revoked_at = now(), updated_at = now()
  FROM promoted
  WHERE session.business_id = promoted.business_id AND session.user_id = promoted.id
    AND session.revoked_at IS NULL
)
UPDATE password_reset_tokens token
SET used_at = now()
FROM promoted
WHERE token.business_id = promoted.business_id AND token.user_id = promoted.id AND token.used_at IS NULL;

ALTER TABLE users ADD CONSTRAINT users_management_role_matches_location_check CHECK (
  (
    role_before_management_id IS NULL
    AND managed_branch_id IS NULL
    AND managed_warehouse_id IS NULL
  ) OR (
    role_before_management_id IS NOT NULL
    AND role_before_management_id <> role_id
    AND (
      (managed_branch_id IS NOT NULL AND managed_branch_id IS NOT DISTINCT FROM branch_id)
      OR (managed_warehouse_id IS NOT NULL AND managed_warehouse_id IS NOT DISTINCT FROM warehouse_id)
    )
  )
);

COMMIT;
