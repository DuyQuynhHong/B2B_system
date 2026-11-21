BEGIN;
INSERT INTO permissions(code,name) VALUES ('data.cost.read','View purchase prices and inventory costs'),('data.profit.read','View profit figures') ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(business_id,role_id,permission_id) SELECT r.business_id,r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.is_system=true AND ((r.code IN ('MANAGER','ACCOUNTANT') AND p.code IN ('data.cost.read','data.profit.read')) OR (r.code='WAREHOUSE' AND p.code='data.cost.read')) ON CONFLICT DO NOTHING;
COMMIT;
