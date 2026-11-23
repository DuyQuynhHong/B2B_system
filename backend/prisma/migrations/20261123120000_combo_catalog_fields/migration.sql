ALTER TABLE combos
ADD COLUMN category_id UUID,
ADD COLUMN brand_id UUID,
ADD COLUMN barcode VARCHAR(100),
ADD COLUMN purchase_price NUMERIC(20, 4) NOT NULL DEFAULT 0,
ADD COLUMN tax_rate NUMERIC(7, 4) NOT NULL DEFAULT 0,
ADD COLUMN warranty_months INTEGER NOT NULL DEFAULT 0,
ADD COLUMN attributes JSONB;

ALTER TABLE combos
ADD CONSTRAINT combos_business_id_category_id_fkey
FOREIGN KEY (business_id, category_id) REFERENCES categories (business_id, id)
ON DELETE NO ACTION ON UPDATE NO ACTION,
ADD CONSTRAINT combos_business_id_brand_id_fkey
FOREIGN KEY (business_id, brand_id) REFERENCES brands (business_id, id)
ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE UNIQUE INDEX combos_business_id_barcode_key
ON combos (business_id, barcode);

CREATE INDEX combos_business_id_category_id_fkey_idx
ON combos (business_id, category_id);

CREATE INDEX combos_business_id_brand_id_fkey_idx
ON combos (business_id, brand_id);

WITH target AS (
  SELECT id AS business_id
  FROM businesses
  WHERE code = 'FE_DEMO_28BAAEC2'
), combo_seed(code, name, category_name, brand_name, purchase_price, selling_price) AS (
  VALUES
    ('COMBO-CAFE-001', 'Combo cà phê sáng', 'Đồ uống', 'Mộc Nhiên', 45500, 55000),
    ('COMBO-GIA-DUNG-001', 'Combo gia dụng tiện ích', 'Gia dụng', 'iKiot Home', 136000, 159000)
)
INSERT INTO combos (
  business_id,
  category_id,
  brand_id,
  code,
  name,
  purchase_price,
  selling_price,
  status
)
SELECT
  target.business_id,
  category.id,
  brand.id,
  combo_seed.code,
  combo_seed.name,
  combo_seed.purchase_price,
  combo_seed.selling_price,
  'ACTIVE'
FROM target
CROSS JOIN combo_seed
JOIN categories category
  ON category.business_id = target.business_id
  AND category.name = combo_seed.category_name
JOIN brands brand
  ON brand.business_id = target.business_id
  AND brand.name = combo_seed.brand_name
WHERE NOT EXISTS (
  SELECT 1
  FROM combos existing
  WHERE existing.business_id = target.business_id
    AND existing.code = combo_seed.code
);

WITH target AS (
  SELECT id AS business_id
  FROM businesses
  WHERE code = 'FE_DEMO_28BAAEC2'
), combo_items_seed(combo_code, product_code, quantity) AS (
  VALUES
    ('COMBO-CAFE-001', 'SP-CAFE-001', 1),
    ('COMBO-CAFE-001', 'SP-NUOC-001', 1),
    ('COMBO-GIA-DUNG-001', 'SP-GAO-001', 1),
    ('COMBO-GIA-DUNG-001', 'SP-HOP-001', 1)
)
INSERT INTO combo_items (business_id, combo_id, product_id, quantity)
SELECT target.business_id, combo.id, product.id, combo_items_seed.quantity
FROM target
CROSS JOIN combo_items_seed
JOIN combos combo
  ON combo.business_id = target.business_id
  AND combo.code = combo_items_seed.combo_code
JOIN products product
  ON product.business_id = target.business_id
  AND product.code = combo_items_seed.product_code
WHERE NOT EXISTS (
  SELECT 1
  FROM combo_items existing
  WHERE existing.business_id = target.business_id
    AND existing.combo_id = combo.id
    AND existing.product_id = product.id
);
