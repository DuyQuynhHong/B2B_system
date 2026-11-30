-- -1 represents an unlimited resource quota for a subscription plan.
ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_max_branches_check;
ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_max_warehouses_check;
ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_max_products_check;
ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_max_employees_check;

ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_max_branches_check CHECK (max_branches >= -1);
ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_max_warehouses_check CHECK (max_warehouses >= -1);
ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_max_products_check CHECK (max_products >= -1);
ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_max_employees_check CHECK (max_employees >= -1);

UPDATE subscription_plans
SET name = 'Dùng thử 7 ngày',
    max_branches = 2,
    max_warehouses = 1,
    max_products = 100,
    max_employees = 2,
    feature_codes = ARRAY['CATALOG', 'INVENTORY', 'POS', 'SALES', 'FULFILLMENT', 'FINANCE', 'REPORTS', 'STAFF']
WHERE code = 'TRIAL';

INSERT INTO subscription_plans (
  code, name, billing_cycle, price, currency,
  max_branches, max_warehouses, max_products, max_employees, feature_codes
) VALUES
  ('PLUS_MONTHLY', 'Plus', 'MONTHLY', 99000, 'VND', 3, 2, 1000, 5,
    ARRAY['CATALOG', 'INVENTORY', 'POS', 'SALES', 'FULFILLMENT', 'FINANCE', 'REPORTS', 'STAFF']),
  ('PLUS_YEARLY', 'Plus Năm', 'YEARLY', 948000, 'VND', 3, 2, 1000, 5,
    ARRAY['CATALOG', 'INVENTORY', 'POS', 'SALES', 'FULFILLMENT', 'FINANCE', 'REPORTS', 'STAFF']),
  ('PRO_MONTHLY', 'Pro', 'MONTHLY', 299000, 'VND', -1, -1, -1, -1,
    ARRAY['CATALOG', 'INVENTORY', 'POS', 'SALES', 'FULFILLMENT', 'FINANCE', 'REPORTS', 'STAFF', 'PRIORITY_SUPPORT']),
  ('PRO_YEARLY', 'Pro Năm', 'YEARLY', 2868000, 'VND', -1, -1, -1, -1,
    ARRAY['CATALOG', 'INVENTORY', 'POS', 'SALES', 'FULFILLMENT', 'FINANCE', 'REPORTS', 'STAFF', 'PRIORITY_SUPPORT'])
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  billing_cycle = EXCLUDED.billing_cycle,
  price = EXCLUDED.price,
  currency = EXCLUDED.currency,
  max_branches = EXCLUDED.max_branches,
  max_warehouses = EXCLUDED.max_warehouses,
  max_products = EXCLUDED.max_products,
  max_employees = EXCLUDED.max_employees,
  feature_codes = EXCLUDED.feature_codes,
  status = 'ACTIVE';
