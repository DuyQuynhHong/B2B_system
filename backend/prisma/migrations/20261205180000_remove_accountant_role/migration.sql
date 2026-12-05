BEGIN;

-- Retire access without deleting any employees or granting a new set of permissions on login.
WITH reassigned AS (
  UPDATE users AS employee
  SET role_id = replacement.id,
      status = CASE WHEN employee.status = 'ACTIVE' THEN 'INACTIVE' ELSE employee.status END,
      updated_at = now()
  FROM roles AS retired, roles AS replacement
  WHERE retired.business_id = employee.business_id
    AND retired.id = employee.role_id
    AND retired.is_system AND retired.code = 'ACCOUNTANT'
    AND replacement.business_id = employee.business_id
    AND replacement.is_system
    AND replacement.code = CASE
      WHEN employee.branch_id IS NULL AND employee.warehouse_id IS NOT NULL THEN 'WAREHOUSE'
      ELSE 'SALES'
    END
  RETURNING employee.business_id, employee.id
), revoked_sessions AS (
  UPDATE auth_sessions AS session
  SET revoked_at = now(), updated_at = now()
  FROM reassigned
  WHERE (session.business_id, session.user_id) = (reassigned.business_id, reassigned.id)
    AND session.revoked_at IS NULL
), expired_resets AS (
  UPDATE password_reset_tokens AS token
  SET used_at = now()
  FROM reassigned
  WHERE (token.business_id, token.user_id) = (reassigned.business_id, reassigned.id)
    AND token.used_at IS NULL
)
UPDATE login_otp_challenges AS challenge
SET used_at = now()
FROM reassigned
WHERE (challenge.business_id, challenge.user_id) = (reassigned.business_id, reassigned.id)
  AND challenge.used_at IS NULL;

-- Existing location managers keep their current role and get a valid role for the next handover.
UPDATE users AS employee
SET role_before_management_id = replacement.id, updated_at = now()
FROM roles AS retired, roles AS replacement
WHERE retired.business_id = employee.business_id
  AND retired.id = employee.role_before_management_id
  AND retired.is_system AND retired.code = 'ACCOUNTANT'
  AND replacement.business_id = employee.business_id
  AND replacement.is_system
  AND replacement.code = CASE
    WHEN employee.managed_warehouse_id IS NOT NULL THEN 'WAREHOUSE'
    ELSE 'SALES'
  END;

DELETE FROM role_permissions AS grant_row
USING roles AS retired
WHERE (grant_row.business_id, grant_row.role_id) = (retired.business_id, retired.id)
  AND retired.is_system AND retired.code = 'ACCOUNTANT';

DELETE FROM roles WHERE is_system AND code = 'ACCOUNTANT';

COMMIT;
