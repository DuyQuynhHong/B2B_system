-- Initial PostgreSQL schema from docs/database-schema.md.
-- Keep CHECK constraints and expression indexes here: Prisma Schema cannot model all of them.

CREATE TYPE entity_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE user_status AS ENUM ('ACTIVE', 'INACTIVE', 'LOCKED');
CREATE TYPE discount_type AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
CREATE TYPE policy_status AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED');
CREATE TYPE import_order_status AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');
CREATE TYPE receipt_status AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');
CREATE TYPE sale_request_status AS ENUM ('DRAFT', 'SUBMITTED', 'QUOTED', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE quotation_status AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED');
CREATE TYPE sales_order_status AS ENUM ('DRAFT', 'CONFIRMED', 'PROCESSING', 'PARTIALLY_DELIVERED', 'DELIVERED', 'COMPLETED', 'CANCELLED');
CREATE TYPE order_payment_status AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE');
CREATE TYPE reservation_status AS ENUM ('ACTIVE', 'RELEASED', 'CONSUMED', 'EXPIRED', 'CANCELLED');
CREATE TYPE delivery_status AS ENUM ('PENDING', 'PREPARING', 'SHIPPED', 'DELIVERED', 'FAILED', 'CANCELLED');
CREATE TYPE invoice_status AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID');
CREATE TYPE payment_method AS ENUM ('CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER');
CREATE TYPE payment_status AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED');
CREATE TYPE sale_return_status AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'COMPLETED', 'CANCELLED');
CREATE TYPE stock_adjustment_status AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REJECTED', 'CANCELLED');
CREATE TYPE inventory_transaction_type AS ENUM ('RECEIPT', 'DELIVERY', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'RESERVATION', 'RELEASE');
CREATE TYPE approval_entity_type AS ENUM ('STOCK_ADJUSTMENT', 'SALE_RETURN', 'DISCOUNT_POLICY', 'SALES_ORDER');
CREATE TYPE approval_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE return_item_condition AS ENUM ('RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER');

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(50) NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(50) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  full_name varchar(120) NOT NULL,
  email varchar(255) NOT NULL UNIQUE,
  phone varchar(20),
  status user_status NOT NULL DEFAULT 'ACTIVE',
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL UNIQUE,
  description text
);

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  tax_code varchar(30),
  email varchar(255),
  phone varchar(20),
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  customer_group_id uuid REFERENCES customer_groups(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  address text NOT NULL,
  province varchar(100),
  district varchar(100),
  ward varchar(100),
  is_default boolean NOT NULL DEFAULT false
);

CREATE TABLE positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL UNIQUE
);

CREATE TABLE customer_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name varchar(120) NOT NULL,
  phone varchar(20),
  email varchar(255),
  position_id uuid REFERENCES positions(id) ON DELETE SET NULL,
  is_primary boolean NOT NULL DEFAULT false
);

CREATE TABLE product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE,
  description text,
  status entity_status NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  category_id uuid NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
  unit varchar(32) NOT NULL,
  base_price numeric(19,4) NOT NULL CHECK (base_price >= 0),
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE discount_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(150) NOT NULL,
  discount_type discount_type NOT NULL,
  discount_value numeric(19,4) NOT NULL CHECK (discount_value >= 0),
  min_quantity numeric(18,3) CHECK (min_quantity > 0),
  max_quantity numeric(18,3) CHECK (max_quantity > 0),
  start_date date NOT NULL,
  end_date date,
  status policy_status NOT NULL DEFAULT 'DRAFT',
  customer_group_id uuid REFERENCES customer_groups(id) ON DELETE SET NULL,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  CONSTRAINT discount_percentage_range CHECK (discount_type <> 'PERCENTAGE' OR discount_value <= 100),
  CONSTRAINT discount_quantity_range CHECK (max_quantity IS NULL OR min_quantity IS NULL OR max_quantity >= min_quantity),
  CONSTRAINT discount_date_range CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE price_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(150) NOT NULL,
  start_date date NOT NULL,
  end_date date,
  status policy_status NOT NULL DEFAULT 'DRAFT',
  customer_group_id uuid REFERENCES customer_groups(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  CONSTRAINT price_list_date_range CHECK (end_date IS NULL OR end_date >= start_date),
  CONSTRAINT price_list_one_audience CHECK (customer_group_id IS NULL OR customer_id IS NULL)
);

CREATE TABLE price_list_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  price_list_id uuid NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  price numeric(19,4) NOT NULL CHECK (price >= 0),
  min_quantity numeric(18,3) NOT NULL DEFAULT 1 CHECK (min_quantity > 0),
  UNIQUE (price_list_id, product_id, min_quantity)
);

CREATE TABLE warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  name varchar(150) NOT NULL,
  address text NOT NULL,
  status entity_status NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reserved_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inventory_available CHECK (reserved_quantity <= quantity),
  UNIQUE (warehouse_id, product_id)
);

CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  tax_code varchar(30),
  email varchar(255),
  phone varchar(20),
  address text,
  status entity_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE import_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  supplier_id uuid NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status import_order_status NOT NULL DEFAULT 'DRAFT',
  order_date date NOT NULL,
  expected_date date,
  total_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  note text,
  CONSTRAINT import_order_expected_date CHECK (expected_date IS NULL OR expected_date >= order_date)
);

CREATE TABLE import_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_order_id uuid NOT NULL REFERENCES import_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(19,4) NOT NULL CHECK (unit_price >= 0),
  received_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  CONSTRAINT import_order_received_limit CHECK (received_quantity <= quantity),
  UNIQUE (import_order_id, product_id)
);

CREATE TABLE product_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  import_order_id uuid NOT NULL REFERENCES import_orders(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  received_date date NOT NULL,
  status receipt_status NOT NULL DEFAULT 'DRAFT',
  note text,
  received_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT
);

CREATE TABLE product_receipt_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_receipt_id uuid NOT NULL REFERENCES product_receipts(id) ON DELETE CASCADE,
  import_order_item_id uuid NOT NULL REFERENCES import_order_items(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  note text,
  UNIQUE (product_receipt_id, import_order_item_id)
);

CREATE TABLE sale_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  status sale_request_status NOT NULL DEFAULT 'DRAFT',
  requested_date date NOT NULL,
  note text,
  requested_by_contact_id uuid NOT NULL REFERENCES customer_contacts(id) ON DELETE RESTRICT
);

CREATE TABLE sale_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_request_id uuid NOT NULL REFERENCES sale_requests(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  note text,
  UNIQUE (sale_request_id, product_id)
);

CREATE TABLE quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status quotation_status NOT NULL DEFAULT 'DRAFT',
  valid_from date NOT NULL,
  valid_until date NOT NULL,
  subtotal numeric(19,4) NOT NULL CHECK (subtotal >= 0),
  discount_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  note text,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  sale_request_id uuid REFERENCES sale_requests(id) ON DELETE SET NULL,
  CONSTRAINT quotation_validity CHECK (valid_until >= valid_from)
);

CREATE TABLE quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(19,4) NOT NULL CHECK (unit_price >= 0),
  discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  discount_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_percent BETWEEN 0 AND 100),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  UNIQUE (quotation_id, product_id)
);

CREATE TABLE sales_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status sales_order_status NOT NULL DEFAULT 'DRAFT',
  order_date date NOT NULL,
  subtotal numeric(19,4) NOT NULL CHECK (subtotal >= 0),
  discount_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  payment_due_date date,
  payment_status order_payment_status NOT NULL DEFAULT 'UNPAID',
  note text,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  request_id uuid REFERENCES sale_requests(id) ON DELETE SET NULL,
  shipping_address_id uuid NOT NULL REFERENCES customer_addresses(id) ON DELETE RESTRICT,
  CONSTRAINT sales_order_payment_due CHECK (payment_due_date IS NULL OR payment_due_date >= order_date)
);

CREATE TABLE sale_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(19,4) NOT NULL CHECK (unit_price >= 0),
  discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  discount_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_percent BETWEEN 0 AND 100),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  delivered_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (delivered_quantity >= 0),
  CONSTRAINT sale_order_delivered_limit CHECK (delivered_quantity <= quantity),
  UNIQUE (sales_order_id, product_id)
);

CREATE TABLE stock_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  sale_order_item_id uuid NOT NULL REFERENCES sale_order_items(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  status reservation_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  batch_no varchar(50),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  status delivery_status NOT NULL DEFAULT 'PENDING',
  delivery_date date,
  received_by varchar(120),
  note text,
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id) ON DELETE RESTRICT,
  shipping_address_id uuid NOT NULL REFERENCES customer_addresses(id) ON DELETE RESTRICT
);

CREATE TABLE delivery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  sale_order_item_id uuid NOT NULL REFERENCES sale_order_items(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  UNIQUE (delivery_id, sale_order_item_id)
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  invoice_date date NOT NULL,
  due_date date NOT NULL,
  subtotal numeric(19,4) NOT NULL CHECK (subtotal >= 0),
  discount_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  paid_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  status invoice_status NOT NULL DEFAULT 'DRAFT',
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  CONSTRAINT invoice_paid_limit CHECK (paid_amount <= total_amount),
  CONSTRAINT invoice_due_date CHECK (due_date >= invoice_date)
);

CREATE TABLE invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(19,4) NOT NULL CHECK (unit_price >= 0),
  discount_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(19,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(19,4) NOT NULL CHECK (total_amount >= 0),
  UNIQUE (invoice_id, product_id)
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  payment_date timestamptz NOT NULL,
  method payment_method NOT NULL,
  reference varchar(100),
  status payment_status NOT NULL DEFAULT 'PENDING',
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT
);

CREATE TABLE payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id) ON DELETE RESTRICT,
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  UNIQUE (payment_id, sales_order_id)
);

CREATE TABLE sale_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_by_contact_id uuid REFERENCES customer_contacts(id) ON DELETE SET NULL,
  status sale_return_status NOT NULL DEFAULT 'REQUESTED',
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id) ON DELETE RESTRICT
);

CREATE TABLE sale_return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_return_id uuid NOT NULL REFERENCES sale_returns(id) ON DELETE CASCADE,
  sale_order_item_id uuid NOT NULL REFERENCES sale_order_items(id) ON DELETE RESTRICT,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  condition return_item_condition NOT NULL,
  note text,
  UNIQUE (sale_return_id, sale_order_item_id)
);

CREATE TABLE stock_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  status stock_adjustment_status NOT NULL DEFAULT 'DRAFT',
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE stock_adjustment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_adjustment_id uuid NOT NULL REFERENCES stock_adjustments(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  system_quantity numeric(18,3) NOT NULL CHECK (system_quantity >= 0),
  actual_quantity numeric(18,3) NOT NULL CHECK (actual_quantity >= 0),
  difference numeric(18,3) NOT NULL,
  CONSTRAINT stock_adjustment_difference CHECK (difference = actual_quantity - system_quantity),
  UNIQUE (stock_adjustment_id, product_id)
);

CREATE TABLE inventory_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  type inventory_transaction_type NOT NULL,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  reference_id uuid,
  reference_type varchar(50),
  note text,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inventory_transaction_reference_pair CHECK ((reference_id IS NULL) = (reference_type IS NULL))
);

CREATE TABLE approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type approval_entity_type NOT NULL,
  reference_id uuid NOT NULL,
  status approval_status NOT NULL DEFAULT 'PENDING',
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT
);

-- Index every single-column FK. PostgreSQL does not create these automatically.
DO $$
DECLARE fk record;
BEGIN
  FOR fk IN
    SELECT c.conrelid::regclass AS table_name, a.attname AS column_name
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f'
      AND c.connamespace = 'public'::regnamespace
      AND array_length(c.conkey, 1) = 1
  LOOP
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %s (%I)',
      'idx_' || fk.table_name::text || '_' || fk.column_name,
      fk.table_name,
      fk.column_name
    );
  END LOOP;
END $$;

-- Human-entered identifiers should not differ only by letter case.
CREATE UNIQUE INDEX users_username_ci_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_ci_key ON users (lower(email));
CREATE UNIQUE INDEX users_phone_key ON users (phone) WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX customers_tax_code_key ON customers (tax_code) WHERE tax_code IS NOT NULL;
CREATE UNIQUE INDEX suppliers_tax_code_key ON suppliers (tax_code) WHERE tax_code IS NOT NULL;
CREATE UNIQUE INDEX payments_reference_key ON payments (reference) WHERE reference IS NOT NULL;
CREATE UNIQUE INDEX customer_addresses_default_key ON customer_addresses (customer_id) WHERE is_default = true;
CREATE UNIQUE INDEX customer_contacts_primary_key ON customer_contacts (customer_id) WHERE is_primary = true;
CREATE UNIQUE INDEX approval_requests_pending_key ON approval_requests (type, reference_id) WHERE status = 'PENDING';

CREATE UNIQUE INDEX customers_code_ci_key ON customers (lower(code));
CREATE UNIQUE INDEX products_code_ci_key ON products (lower(code));
CREATE UNIQUE INDEX warehouses_code_ci_key ON warehouses (lower(code));
CREATE UNIQUE INDEX suppliers_code_ci_key ON suppliers (lower(code));
CREATE UNIQUE INDEX import_orders_code_ci_key ON import_orders (lower(code));
CREATE UNIQUE INDEX product_receipts_code_ci_key ON product_receipts (lower(code));
CREATE UNIQUE INDEX sale_requests_code_ci_key ON sale_requests (lower(code));
CREATE UNIQUE INDEX quotations_code_ci_key ON quotations (lower(code));
CREATE UNIQUE INDEX sales_orders_code_ci_key ON sales_orders (lower(code));
CREATE UNIQUE INDEX deliveries_code_ci_key ON deliveries (lower(code));
CREATE UNIQUE INDEX invoices_code_ci_key ON invoices (lower(code));
CREATE UNIQUE INDEX payments_code_ci_key ON payments (lower(code));
CREATE UNIQUE INDEX sale_returns_code_ci_key ON sale_returns (lower(code));
CREATE UNIQUE INDEX stock_adjustments_code_ci_key ON stock_adjustments (lower(code));

CREATE INDEX users_status_idx ON users (status);
CREATE INDEX customers_status_name_idx ON customers (status, name);
CREATE INDEX products_status_name_idx ON products (status, name);
CREATE INDEX discount_policies_active_dates_idx ON discount_policies (status, start_date, end_date);
CREATE INDEX price_lists_active_dates_idx ON price_lists (status, start_date, end_date);
CREATE INDEX inventory_transactions_stock_date_idx ON inventory_transactions (warehouse_id, product_id, created_at);
CREATE INDEX inventory_transactions_reference_idx ON inventory_transactions (reference_type, reference_id);
CREATE INDEX stock_reservations_status_date_idx ON stock_reservations (status, created_at);
CREATE INDEX suppliers_status_name_idx ON suppliers (status, name);
CREATE INDEX import_orders_status_date_idx ON import_orders (status, order_date);
CREATE INDEX product_receipts_status_date_idx ON product_receipts (status, received_date);
CREATE INDEX sale_requests_status_date_idx ON sale_requests (status, requested_date);
CREATE INDEX quotations_status_valid_until_idx ON quotations (status, valid_until);
CREATE INDEX sales_orders_status_date_idx ON sales_orders (status, order_date);
CREATE INDEX sales_orders_payment_due_idx ON sales_orders (payment_status, payment_due_date);
CREATE INDEX deliveries_status_date_idx ON deliveries (status, delivery_date);
CREATE INDEX deliveries_batch_no_idx ON deliveries (batch_no);
CREATE INDEX invoices_status_due_idx ON invoices (status, due_date);
CREATE INDEX payments_status_date_idx ON payments (status, payment_date);
CREATE INDEX sale_returns_status_date_idx ON sale_returns (status, created_at);
CREATE INDEX stock_adjustments_status_date_idx ON stock_adjustments (status, created_at);
CREATE INDEX approval_requests_status_date_idx ON approval_requests (status, created_at);
CREATE INDEX approval_requests_reference_idx ON approval_requests (type, reference_id);
