CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  actor_user_id uuid NOT NULL,
  branch_id uuid,
  action varchar(100) NOT NULL,
  resource varchar(100) NOT NULL,
  resource_id uuid,
  request_id uuid NOT NULL,
  "before" jsonb NOT NULL,
  "after" jsonb NOT NULL,
  input jsonb NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id) REFERENCES businesses(id),
  FOREIGN KEY (business_id, actor_user_id) REFERENCES users(business_id, id),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id)
);
CREATE INDEX audit_logs_business_id_created_at_id_idx ON audit_logs(business_id, created_at, id);
CREATE INDEX audit_logs_business_id_resource_resource_id_idx ON audit_logs(business_id, resource, resource_id);
CREATE INDEX audit_logs_business_id_actor_user_id_created_at_idx ON audit_logs(business_id, actor_user_id, created_at);
INSERT INTO permissions(code, name) VALUES ('audit.read', 'Read business audit log') ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(business_id, role_id, permission_id)
SELECT r.business_id, r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'MANAGER' AND r.is_system = true AND p.code = 'audit.read'
ON CONFLICT DO NOTHING;
