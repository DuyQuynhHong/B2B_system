CREATE TYPE crm_catalog_kind AS ENUM ('CUSTOMER_GROUP', 'POSITION');
CREATE TYPE quotation_status AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'CANCELLED');

CREATE TABLE crm_catalog_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id),
  kind crm_catalog_kind NOT NULL,
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  name_key varchar(200) NOT NULL,
  description varchar(500),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT crm_catalog_entries_business_id_kind_name_key_key UNIQUE (business_id, kind, name_key)
);

CREATE TABLE quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id),
  branch_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  created_by uuid NOT NULL,
  code varchar(50) NOT NULL,
  customer_name varchar(250) NOT NULL,
  status quotation_status NOT NULL DEFAULT 'DRAFT',
  valid_until date NOT NULL,
  note varchar(2000),
  total_amount numeric(20,4) NOT NULL CHECK (total_amount >= 0),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT quotations_business_id_id_key UNIQUE (business_id, id),
  CONSTRAINT quotations_business_id_code_key UNIQUE (business_id, code),
  FOREIGN KEY (business_id, branch_id) REFERENCES branches(business_id, id),
  FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id),
  FOREIGN KEY (business_id, created_by) REFERENCES users(business_id, id)
);

CREATE INDEX quotations_business_id_branch_id_created_at_id_idx ON quotations (business_id, branch_id, created_at, id);
CREATE INDEX quotations_business_id_created_at_id_idx ON quotations (business_id, created_at, id);

CREATE TABLE quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id),
  quotation_id uuid NOT NULL,
  product_id uuid NOT NULL,
  item_code varchar(100) NOT NULL,
  item_name varchar(250) NOT NULL,
  unit varchar(50) NOT NULL,
  quantity numeric(20,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(20,4) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(20,4) NOT NULL CHECK (line_total = round(quantity * unit_price, 4)),
  sequence integer NOT NULL CHECK (sequence > 0),
  CONSTRAINT quotation_items_business_id_quotation_id_product_id_key UNIQUE (business_id, quotation_id, product_id),
  FOREIGN KEY (business_id, quotation_id) REFERENCES quotations(business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)
);

CREATE INDEX quotation_items_business_id_quotation_id_sequence_idx ON quotation_items (business_id, quotation_id, sequence);
