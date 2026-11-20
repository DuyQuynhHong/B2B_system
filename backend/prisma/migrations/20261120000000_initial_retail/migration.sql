-- Initial retail SaaS schema. Apply once to an empty PostgreSQL database.
-- Business workflows (posting, stock locking, quotas and authorization) belong
-- in application transactions; these constraints protect structural integrity.
BEGIN;

CREATE TYPE entity_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE billing_cycle AS ENUM ('MONTHLY', 'YEARLY');
CREATE TYPE subscription_status AS ENUM ('TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED');
CREATE TYPE payment_method AS ENUM ('CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER');
CREATE TYPE payment_status AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED');
CREATE TYPE discount_type AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
CREATE TYPE purchase_status AS ENUM ('DRAFT', 'CONFIRMED', 'COMPLETED', 'CANCELLED');
CREATE TYPE transfer_status AS ENUM ('DRAFT', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED');
CREATE TYPE adjustment_status AS ENUM ('DRAFT', 'CONFIRMED', 'POSTED', 'CANCELLED');
CREATE TYPE order_channel AS ENUM ('POS', 'DELIVERY');
CREATE TYPE order_status AS ENUM (
  'DRAFT', 'CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING', 'COMPLETED', 'CANCELLED'
);
CREATE TYPE order_payment_status AS ENUM (
  'UNPAID', 'PARTIALLY_PAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'
);
CREATE TYPE order_item_type AS ENUM ('PRODUCT', 'COMBO');
CREATE TYPE return_status AS ENUM (
  'DRAFT', 'CONFIRMED', 'RECEIVED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'COMPLETED', 'CANCELLED'
);
CREATE TYPE return_condition AS ENUM ('RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER');
CREATE TYPE delivery_status AS ENUM (
  'PENDING', 'ASSIGNED', 'DELIVERING', 'DELIVERED', 'FAILED', 'CANCELLED'
);
CREATE TYPE invoice_status AS ENUM ('DRAFT', 'ISSUED', 'CANCELLED');
CREATE TYPE cashbook_type AS ENUM ('INCOME', 'EXPENSE');
CREATE TYPE cashbook_status AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');
CREATE TYPE settlement_status AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE schedule_status AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');
CREATE TYPE reservation_status AS ENUM ('ACTIVE', 'CONSUMED', 'RELEASED', 'EXPIRED');
CREATE TYPE inventory_transaction_type AS ENUM (
  'PURCHASE_IN', 'SALE_OUT', 'TRANSFER_OUT', 'TRANSFER_IN', 'RETURN_IN',
  'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'REVERSAL_IN', 'REVERSAL_OUT'
);

CREATE DOMAIN nonnegative_money AS numeric(20, 4) CHECK (VALUE >= 0 AND VALUE <> 'NaN'::numeric);
CREATE DOMAIN positive_quantity AS numeric(20, 3) CHECK (VALUE > 0 AND VALUE <> 'NaN'::numeric);
CREATE DOMAIN stock_quantity AS numeric(20, 3) CHECK (VALUE <> 'NaN'::numeric);
CREATE DOMAIN signed_money AS numeric(20, 4) CHECK (VALUE <> 'NaN'::numeric);
CREATE DOMAIN tax_percentage AS numeric(7, 4) CHECK (VALUE BETWEEN 0 AND 100);

CREATE TABLE businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(50) NOT NULL CHECK (btrim(code) <> ''),
  name varchar(200) NOT NULL CHECK (btrim(name) <> ''),
  tax_code varchar(50),
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX businesses_code_key ON businesses (lower(code));

CREATE TABLE subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(50) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  billing_cycle billing_cycle NOT NULL,
  price nonnegative_money NOT NULL,
  currency varchar(3) NOT NULL DEFAULT 'VND' CHECK (currency ~ '^[A-Z]{3}$'),
  max_branches integer NOT NULL CHECK (max_branches >= 0),
  max_warehouses integer NOT NULL CHECK (max_warehouses >= 0),
  max_products integer NOT NULL CHECK (max_products >= 0),
  max_employees integer NOT NULL CHECK (max_employees >= 0),
  feature_codes text[] NOT NULL DEFAULT '{}',
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  plan_id uuid NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status subscription_status NOT NULL DEFAULT 'TRIAL',
  auto_renew boolean NOT NULL DEFAULT false,
  trial_ends_at timestamptz,
  plan_snapshot jsonb NOT NULL CHECK (jsonb_typeof(plan_snapshot) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  CHECK (end_at > start_at),
  CHECK (trial_ends_at IS NULL OR trial_ends_at BETWEEN start_at AND end_at)
);
CREATE UNIQUE INDEX subscriptions_one_current_key ON subscriptions (business_id)
  WHERE status IN ('TRIAL', 'ACTIVE');

CREATE TABLE subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  subscription_id uuid NOT NULL,
  amount nonnegative_money NOT NULL CHECK (amount > 0),
  currency varchar(3) NOT NULL DEFAULT 'VND' CHECK (currency ~ '^[A-Z]{3}$'),
  method payment_method NOT NULL,
  payment_date timestamptz NOT NULL DEFAULT now(),
  status payment_status NOT NULL DEFAULT 'PENDING',
  reference_no varchar(200),
  idempotency_key varchar(200) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, subscription_id) REFERENCES subscriptions(business_id, id)
);

CREATE TABLE permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(100) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  description text
);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  code varchar(50) NOT NULL,
  name varchar(100) NOT NULL,
  description text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code)
);
CREATE UNIQUE INDEX roles_name_key ON roles (business_id, lower(name));

CREATE TABLE role_permissions (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  role_id uuid NOT NULL,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT,
  PRIMARY KEY (business_id, role_id, permission_id),
  FOREIGN KEY (business_id, role_id) REFERENCES roles(business_id, id)
);

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  code varchar(50) NOT NULL,
  name varchar(200) NOT NULL,
  address text,
  phone varchar(30),
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code)
);

CREATE TABLE warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  branch_id uuid,
  code varchar(50) NOT NULL,
  name varchar(200) NOT NULL,
  address text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id)
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  branch_id uuid,
  role_id uuid NOT NULL,
  username varchar(100) NOT NULL CHECK (btrim(username) <> ''),
  password_hash text NOT NULL CHECK (btrim(password_hash) <> ''),
  full_name varchar(200) NOT NULL,
  email varchar(254),
  phone varchar(30),
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, role_id) REFERENCES roles(business_id, id),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id)
);
CREATE UNIQUE INDEX users_username_key ON users (business_id, lower(username));
CREATE UNIQUE INDEX users_email_key ON users (business_id, lower(email)) WHERE email IS NOT NULL;

CREATE TABLE business_settings (
  business_id uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE RESTRICT,
  default_tax_rate tax_percentage NOT NULL DEFAULT 0,
  allow_negative_stock boolean NOT NULL DEFAULT false,
  invoice_prefix varchar(20) NOT NULL DEFAULT 'INV',
  order_prefix varchar(20) NOT NULL DEFAULT 'ORD',
  currency varchar(3) NOT NULL DEFAULT 'VND' CHECK (currency ~ '^[A-Z]{3}$'),
  timezone varchar(100) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  default_warehouse_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, default_warehouse_id) REFERENCES warehouses(business_id, id)
);

CREATE TABLE employee_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  work_date date NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status schedule_status NOT NULL DEFAULT 'SCHEDULED',
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, user_id) REFERENCES users(business_id, id),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id),
  CHECK (ends_at > starts_at)
);

CREATE TABLE holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  name varchar(200) NOT NULL,
  holiday_date date NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, holiday_date, name)
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  name varchar(200) NOT NULL,
  description text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id)
);
CREATE UNIQUE INDEX categories_name_key ON categories (business_id, lower(name));

CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  name varchar(200) NOT NULL,
  description text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id)
);
CREATE UNIQUE INDEX brands_name_key ON brands (business_id, lower(name));

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  category_id uuid,
  brand_id uuid,
  code varchar(50) NOT NULL,
  sku varchar(100),
  barcode varchar(100),
  name varchar(250) NOT NULL,
  unit varchar(50) NOT NULL,
  purchase_price nonnegative_money NOT NULL DEFAULT 0,
  selling_price nonnegative_money NOT NULL DEFAULT 0,
  tax_rate tax_percentage NOT NULL DEFAULT 0,
  warranty_months integer NOT NULL DEFAULT 0 CHECK (warranty_months >= 0),
  description text,
  image_url text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  UNIQUE (business_id, sku),
  UNIQUE (business_id, barcode),
  FOREIGN KEY (business_id, category_id) REFERENCES categories(business_id, id),
  FOREIGN KEY (business_id, brand_id) REFERENCES brands(business_id, id)
);

CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  url text NOT NULL,
  storage_key text,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE TABLE combos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  code varchar(50) NOT NULL,
  name varchar(250) NOT NULL,
  selling_price nonnegative_money NOT NULL,
  description text,
  image_url text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code)
);

CREATE TABLE combo_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  combo_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity positive_quantity NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, combo_id, product_id),
  FOREIGN KEY (business_id, combo_id) REFERENCES combos(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  code varchar(50) NOT NULL,
  name varchar(250) NOT NULL,
  tax_code varchar(50),
  phone varchar(30),
  email varchar(254),
  address text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code)
);

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  code varchar(50) NOT NULL,
  name varchar(250) NOT NULL,
  phone varchar(30),
  email varchar(254),
  address text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code)
);

CREATE TABLE inventories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity stock_quantity NOT NULL DEFAULT 0,
  reserved_quantity stock_quantity NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  reorder_level stock_quantity NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, warehouse_id, product_id),
  FOREIGN KEY (business_id, warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE TABLE purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  supplier_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  created_by uuid NOT NULL,
  code varchar(50) NOT NULL,
  purchase_date date NOT NULL,
  status purchase_status NOT NULL DEFAULT 'DRAFT',
  subtotal nonnegative_money NOT NULL DEFAULT 0,
  discount_amount nonnegative_money NOT NULL DEFAULT 0,
  tax_amount nonnegative_money NOT NULL DEFAULT 0,
  total_amount nonnegative_money NOT NULL DEFAULT 0,
  note text,
  completed_at timestamptz,
  cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, supplier_id) REFERENCES suppliers(business_id, id),
  FOREIGN KEY (business_id, warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id),
  CHECK (discount_amount <= subtotal),
  CHECK (total_amount = subtotal - discount_amount + tax_amount)
);

CREATE TABLE purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  purchase_id uuid NOT NULL,
  product_id uuid NOT NULL,
  code varchar(50),
  quantity positive_quantity NOT NULL,
  unit_price nonnegative_money NOT NULL,
  discount_amount nonnegative_money NOT NULL DEFAULT 0,
  tax_rate tax_percentage NOT NULL DEFAULT 0,
  tax_amount nonnegative_money NOT NULL DEFAULT 0,
  line_total nonnegative_money NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, purchase_id) REFERENCES purchases(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id),
  CHECK (discount_amount <= round(quantity * unit_price, 4)),
  CHECK (line_total = round(quantity * unit_price, 4) - discount_amount + tax_amount)
);

CREATE TABLE stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  source_warehouse_id uuid NOT NULL,
  target_warehouse_id uuid NOT NULL,
  created_by uuid NOT NULL,
  code varchar(50) NOT NULL,
  transfer_date date NOT NULL,
  status transfer_status NOT NULL DEFAULT 'DRAFT',
  note text,
  sent_at timestamptz,
  received_at timestamptz,
  cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, source_warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, target_warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id),
  CHECK (source_warehouse_id <> target_warehouse_id)
);

CREATE TABLE stock_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  transfer_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity positive_quantity NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, transfer_id, product_id),
  FOREIGN KEY (business_id, transfer_id) REFERENCES stock_transfers(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE TABLE stock_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL,
  created_by uuid NOT NULL,
  code varchar(50) NOT NULL,
  reason text NOT NULL,
  status adjustment_status NOT NULL DEFAULT 'DRAFT',
  confirmed_at timestamptz,
  posted_at timestamptz,
  cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id)
);

CREATE TABLE stock_adjustment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  adjustment_id uuid NOT NULL,
  product_id uuid NOT NULL,
  system_quantity stock_quantity NOT NULL,
  actual_quantity stock_quantity NOT NULL CHECK (actual_quantity >= 0),
  difference numeric(20, 3) GENERATED ALWAYS AS (actual_quantity - system_quantity) STORED,
  inventory_version integer NOT NULL CHECK (inventory_version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, adjustment_id, product_id),
  FOREIGN KEY (business_id, adjustment_id) REFERENCES stock_adjustments(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE TABLE promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  code varchar(50) NOT NULL,
  name varchar(200) NOT NULL,
  discount_type discount_type NOT NULL,
  discount_value nonnegative_money NOT NULL,
  min_order_amount nonnegative_money NOT NULL DEFAULT 0,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  CHECK (end_at > start_at),
  CHECK (discount_type <> 'PERCENTAGE' OR discount_value <= 100)
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  warehouse_id uuid,
  customer_id uuid,
  created_by uuid NOT NULL,
  promotion_id uuid,
  code varchar(50) NOT NULL,
  channel order_channel NOT NULL DEFAULT 'POS',
  order_date timestamptz NOT NULL DEFAULT now(),
  status order_status NOT NULL DEFAULT 'DRAFT',
  subtotal nonnegative_money NOT NULL DEFAULT 0,
  discount_type discount_type,
  discount_value nonnegative_money NOT NULL DEFAULT 0,
  discount_amount nonnegative_money NOT NULL DEFAULT 0,
  promotion_code varchar(50),
  promotion_discount_type discount_type,
  promotion_discount_value nonnegative_money,
  promotion_discount_amount nonnegative_money NOT NULL DEFAULT 0,
  tax_amount nonnegative_money NOT NULL DEFAULT 0,
  total_amount nonnegative_money NOT NULL DEFAULT 0,
  currency varchar(3) NOT NULL DEFAULT 'VND' CHECK (currency ~ '^[A-Z]{3}$'),
  payment_status order_payment_status NOT NULL DEFAULT 'UNPAID',
  note text,
  completed_at timestamptz,
  cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, id, branch_id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id),
  FOREIGN KEY (business_id, warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id),
  FOREIGN KEY (business_id, promotion_id) REFERENCES promotions(business_id, id),
  CHECK (status IN ('DRAFT', 'CANCELLED') OR warehouse_id IS NOT NULL),
  CHECK (discount_type IS NOT NULL OR discount_value = 0),
  CHECK (discount_type <> 'PERCENTAGE' OR discount_value <= 100),
  CHECK (discount_amount + promotion_discount_amount <= subtotal),
  CHECK (total_amount = subtotal - discount_amount - promotion_discount_amount + tax_amount),
  CHECK (
    (promotion_id IS NULL AND promotion_code IS NULL AND promotion_discount_type IS NULL
      AND promotion_discount_value IS NULL AND promotion_discount_amount = 0)
    OR
    (promotion_id IS NOT NULL AND promotion_code IS NOT NULL
      AND promotion_discount_type IS NOT NULL AND promotion_discount_value IS NOT NULL)
  ),
  CHECK (promotion_discount_type <> 'PERCENTAGE' OR promotion_discount_value <= 100)
);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  item_type order_item_type NOT NULL,
  product_id uuid,
  combo_id uuid,
  item_code varchar(100) NOT NULL,
  item_name varchar(250) NOT NULL,
  unit varchar(50) NOT NULL,
  quantity positive_quantity NOT NULL,
  unit_price nonnegative_money NOT NULL,
  cost_price nonnegative_money NOT NULL,
  discount_amount nonnegative_money NOT NULL DEFAULT 0,
  tax_rate tax_percentage NOT NULL DEFAULT 0,
  tax_amount nonnegative_money NOT NULL DEFAULT 0,
  line_total nonnegative_money NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, order_id, id),
  FOREIGN KEY (business_id, order_id) REFERENCES orders(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id),
  FOREIGN KEY (business_id, combo_id) REFERENCES combos(business_id, id),
  CHECK (
    (item_type = 'PRODUCT' AND product_id IS NOT NULL AND combo_id IS NULL)
    OR (item_type = 'COMBO' AND combo_id IS NOT NULL AND product_id IS NULL)
  ),
  CHECK (discount_amount <= round(quantity * unit_price, 4)),
  CHECK (line_total = round(quantity * unit_price, 4) - discount_amount + tax_amount)
);

-- Immutable at posting time: one unit of a sold item consumes these components.
CREATE TABLE order_item_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_item_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity_per_item positive_quantity NOT NULL,
  unit_cost nonnegative_money NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, order_item_id, product_id),
  FOREIGN KEY (business_id, order_item_id) REFERENCES order_items(business_id, id),
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE TABLE stock_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  order_item_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity positive_quantity NOT NULL,
  status reservation_status NOT NULL DEFAULT 'ACTIVE',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, order_id, order_item_id)
    REFERENCES order_items(business_id, order_id, id),
  FOREIGN KEY (business_id, warehouse_id, product_id)
    REFERENCES inventories(business_id, warehouse_id, product_id)
);
CREATE UNIQUE INDEX stock_reservations_active_key
  ON stock_reservations (business_id, order_item_id, warehouse_id, product_id)
  WHERE status = 'ACTIVE';

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  created_by uuid NOT NULL,
  method payment_method NOT NULL,
  amount nonnegative_money NOT NULL CHECK (amount > 0),
  received_amount nonnegative_money,
  change_amount nonnegative_money,
  reference_no varchar(200),
  status payment_status NOT NULL DEFAULT 'PENDING',
  payment_date timestamptz NOT NULL DEFAULT now(),
  idempotency_key varchar(200) NOT NULL,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, order_id, id),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, order_id, branch_id) REFERENCES orders(business_id, id, branch_id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id),
  CHECK (
    (method = 'CASH' AND received_amount IS NOT NULL AND change_amount IS NOT NULL
      AND received_amount >= amount AND change_amount = received_amount - amount)
    OR (method <> 'CASH' AND received_amount IS NULL AND change_amount IS NULL)
  )
);

CREATE TABLE returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  created_by uuid NOT NULL,
  code varchar(50) NOT NULL,
  reason text NOT NULL,
  status return_status NOT NULL DEFAULT 'DRAFT',
  refund_amount nonnegative_money NOT NULL DEFAULT 0,
  received_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, order_id, id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, order_id) REFERENCES orders(business_id, id),
  FOREIGN KEY (business_id, warehouse_id) REFERENCES warehouses(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id)
);

CREATE TABLE return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  return_id uuid NOT NULL,
  order_id uuid NOT NULL,
  order_item_id uuid NOT NULL,
  quantity positive_quantity NOT NULL,
  condition return_condition NOT NULL,
  refund_amount nonnegative_money NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, order_id, return_id) REFERENCES returns(business_id, order_id, id),
  FOREIGN KEY (business_id, order_id, order_item_id)
    REFERENCES order_items(business_id, order_id, id)
);

CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  return_id uuid,
  payment_id uuid NOT NULL,
  created_by uuid NOT NULL,
  method payment_method NOT NULL,
  amount nonnegative_money NOT NULL CHECK (amount > 0),
  status payment_status NOT NULL DEFAULT 'PENDING',
  reference_no varchar(200),
  reason text NOT NULL,
  refunded_at timestamptz,
  idempotency_key varchar(200) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, order_id, return_id) REFERENCES returns(business_id, order_id, id),
  FOREIGN KEY (business_id, order_id, payment_id) REFERENCES payments(business_id, order_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id)
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  invoice_no varchar(100) NOT NULL,
  invoice_date date NOT NULL,
  subtotal nonnegative_money NOT NULL,
  discount_amount nonnegative_money NOT NULL DEFAULT 0,
  tax_amount nonnegative_money NOT NULL DEFAULT 0,
  total_amount nonnegative_money NOT NULL,
  status invoice_status NOT NULL DEFAULT 'DRAFT',
  seller_snapshot jsonb NOT NULL CHECK (jsonb_typeof(seller_snapshot) = 'object'),
  buyer_snapshot jsonb NOT NULL CHECK (jsonb_typeof(buyer_snapshot) = 'object'),
  items_snapshot jsonb NOT NULL CHECK (jsonb_typeof(items_snapshot) = 'array'),
  issued_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, order_id),
  UNIQUE (business_id, invoice_no),
  FOREIGN KEY (business_id, order_id) REFERENCES orders(business_id, id),
  CHECK (discount_amount <= subtotal),
  CHECK (total_amount = subtotal - discount_amount + tax_amount)
);

CREATE TABLE deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  assigned_to uuid,
  code varchar(50) NOT NULL,
  recipient_name varchar(200) NOT NULL,
  recipient_phone varchar(30) NOT NULL,
  delivery_address text NOT NULL,
  status delivery_status NOT NULL DEFAULT 'PENDING',
  assigned_at timestamptz,
  started_at timestamptz,
  delivered_at timestamptz,
  failure_reason text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, order_id),
  UNIQUE (business_id, code),
  FOREIGN KEY (business_id, order_id) REFERENCES orders(business_id, id),
  FOREIGN KEY (business_id, assigned_to) REFERENCES users(business_id, id),
  CHECK (status NOT IN ('ASSIGNED', 'DELIVERING', 'DELIVERED') OR assigned_to IS NOT NULL)
);

-- Manual cashbook movements only. Sales payments and refunds are separate
-- ledgers; settlement must include each source exactly once.
CREATE TABLE cashbook_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  created_by uuid NOT NULL,
  code varchar(50) NOT NULL,
  type cashbook_type NOT NULL,
  category varchar(100) NOT NULL,
  amount nonnegative_money NOT NULL CHECK (amount > 0),
  method payment_method NOT NULL,
  status cashbook_status NOT NULL DEFAULT 'DRAFT',
  reference_type varchar(50),
  reference_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  note text,
  cancelled_at timestamptz,
  idempotency_key varchar(200) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id),
  CHECK ((reference_type IS NULL) = (reference_id IS NULL))
);

CREATE TABLE cash_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  user_id uuid NOT NULL,
  code varchar(50) NOT NULL,
  settlement_date date NOT NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  opening_cash nonnegative_money NOT NULL DEFAULT 0,
  system_cash signed_money NOT NULL DEFAULT 0,
  actual_cash nonnegative_money,
  difference numeric(20, 4) GENERATED ALWAYS AS (actual_cash - system_cash) STORED,
  status settlement_status NOT NULL DEFAULT 'OPEN',
  note text,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, code),
  UNIQUE (business_id, branch_id, period_start),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id),
  FOREIGN KEY (business_id, user_id) REFERENCES users(business_id, id),
  CHECK (period_end > period_start),
  CHECK (status <> 'CLOSED' OR (actual_cash IS NOT NULL AND closed_at IS NOT NULL))
);
CREATE UNIQUE INDEX cash_settlements_one_open_key ON cash_settlements (business_id, branch_id)
  WHERE status = 'OPEN';

CREATE TABLE inventory_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL,
  product_id uuid NOT NULL,
  created_by uuid NOT NULL,
  type inventory_transaction_type NOT NULL,
  quantity stock_quantity NOT NULL CHECK (quantity <> 0),
  reference_type varchar(50) NOT NULL,
  reference_id uuid NOT NULL,
  reference_item_id uuid,
  operation_key varchar(200) NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, operation_key),
  FOREIGN KEY (business_id, warehouse_id, product_id)
    REFERENCES inventories(business_id, warehouse_id, product_id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id),
  CHECK (
    (type IN ('PURCHASE_IN', 'TRANSFER_IN', 'RETURN_IN', 'ADJUSTMENT_IN', 'REVERSAL_IN')
      AND quantity > 0)
    OR (type IN ('SALE_OUT', 'TRANSFER_OUT', 'ADJUSTMENT_OUT', 'REVERSAL_OUT') AND quantity < 0)
  )
);

-- Tenant-leading foreign-key indexes support joins and parent integrity checks.
-- The block only indexes explicitly declared FK columns without an existing
-- usable prefix; primary keys and unique constraints already have indexes.
DO $$
DECLARE
  fk record;
  column_names text;
BEGIN
  FOR fk IN
    SELECT con.oid, con.conrelid, con.conkey, con.conname, rel.relname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    WHERE con.contype = 'f' AND ns.nspname = 'public'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_index idx
      WHERE idx.indrelid = fk.conrelid AND idx.indisvalid AND idx.indpred IS NULL
        AND idx.indnkeyatts >= cardinality(fk.conkey)
        AND NOT EXISTS (
          SELECT 1 FROM unnest(fk.conkey) WITH ORDINALITY AS key(attnum, ordinality)
          WHERE idx.indkey[key.ordinality::integer - 1] <> key.attnum
        )
    ) THEN
      SELECT string_agg(quote_ident(att.attname), ', ' ORDER BY key.ordinality)
        INTO column_names
      FROM unnest(fk.conkey) WITH ORDINALITY AS key(attnum, ordinality)
      JOIN pg_attribute att ON att.attrelid = fk.conrelid AND att.attnum = key.attnum;
      EXECUTE format('CREATE INDEX %I ON %I (%s)',
        fk.conname || '_idx', fk.relname, column_names);
    END IF;
  END LOOP;
END;
$$;

ALTER INDEX inventory_transactions_business_id_warehouse_id_product_id_fkey
  RENAME TO inventory_transactions_stock_fk_idx;

CREATE INDEX orders_branch_date_idx ON orders (business_id, branch_id, order_date DESC);
CREATE INDEX orders_status_date_idx ON orders (business_id, status, order_date DESC);
CREATE INDEX payments_branch_date_idx ON payments (business_id, branch_id, payment_date);
CREATE INDEX refunds_order_status_idx ON refunds (business_id, order_id, status);
CREATE INDEX inventories_product_idx ON inventories (business_id, product_id);
CREATE INDEX inventory_transactions_card_idx
  ON inventory_transactions (business_id, warehouse_id, product_id, created_at, id);
CREATE INDEX deliveries_assignee_status_idx ON deliveries (business_id, assigned_to, status);
CREATE INDEX cashbook_entries_branch_date_idx
  ON cashbook_entries (business_id, branch_id, occurred_at);
CREATE INDEX stock_reservations_expiry_idx ON stock_reservations (expires_at)
  WHERE status = 'ACTIVE';

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = statement_timestamp();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'updated_at'
  LOOP
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON %I '
      'FOR EACH ROW EXECUTE FUNCTION set_updated_at()', target.table_name
    );
  END LOOP;
END;
$$;

COMMIT;
