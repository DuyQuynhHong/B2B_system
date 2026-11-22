BEGIN;

WITH target AS (
  SELECT id AS business_id
  FROM businesses
  WHERE code = 'FE_DEMO_28BAAEC2'
), seed_categories(name, description) AS (
  VALUES
    ('Đồ uống', 'Nước giải khát, cà phê và trà đóng chai.'),
    ('Thực phẩm khô', 'Các mặt hàng thực phẩm đóng gói và bảo quản khô.'),
    ('Gia dụng', 'Đồ dùng tiện ích cho gia đình và cửa hàng.')
)
INSERT INTO categories (business_id, name, description, status)
SELECT target.business_id, seed_categories.name, seed_categories.description, 'ACTIVE'
FROM target
CROSS JOIN seed_categories
WHERE NOT EXISTS (
  SELECT 1
  FROM categories existing
  WHERE existing.business_id = target.business_id
    AND existing.name = seed_categories.name
);

WITH target AS (
  SELECT id AS business_id
  FROM businesses
  WHERE code = 'FE_DEMO_28BAAEC2'
), seed_brands(name, description) AS (
  VALUES
    ('iKiot Home', 'Nhãn hàng gia dụng và tiện ích cửa hàng.'),
    ('Mộc Nhiên', 'Các sản phẩm đồ uống và thực phẩm có nguồn gốc tự nhiên.'),
    ('Vị Việt', 'Thực phẩm đóng gói phục vụ nhu cầu hằng ngày.')
)
INSERT INTO brands (business_id, name, description, status)
SELECT target.business_id, seed_brands.name, seed_brands.description, 'ACTIVE'
FROM target
CROSS JOIN seed_brands
WHERE NOT EXISTS (
  SELECT 1
  FROM brands existing
  WHERE existing.business_id = target.business_id
    AND existing.name = seed_brands.name
);

WITH target AS (
  SELECT id AS business_id
  FROM businesses
  WHERE code = 'FE_DEMO_28BAAEC2'
), product_seed(code, sku, name, unit, purchase_price, selling_price, category_name, brand_name) AS (
  VALUES
    ('SP-NUOC-001', 'SKU-NUOC-001', 'Nước suối Mộc Nhiên 500ml', 'chai', 3500, 5000, 'Đồ uống', 'Mộc Nhiên'),
    ('SP-CAFE-001', 'SKU-CAFE-001', 'Cà phê rang xay Mộc Nhiên', 'gói', 42000, 59000, 'Đồ uống', 'Mộc Nhiên'),
    ('SP-GAO-001', 'SKU-GAO-001', 'Gạo thơm Vị Việt 5kg', 'túi', 118000, 145000, 'Thực phẩm khô', 'Vị Việt'),
    ('SP-HOP-001', 'SKU-HOP-001', 'Hộp đựng thực phẩm iKiot', 'cái', 18000, 29000, 'Gia dụng', 'iKiot Home')
)
INSERT INTO products (
  business_id,
  category_id,
  brand_id,
  code,
  sku,
  name,
  unit,
  purchase_price,
  selling_price,
  status
)
SELECT
  target.business_id,
  category.id,
  brand.id,
  product_seed.code,
  product_seed.sku,
  product_seed.name,
  product_seed.unit,
  product_seed.purchase_price,
  product_seed.selling_price,
  'ACTIVE'
FROM target
CROSS JOIN product_seed
JOIN categories category
  ON category.business_id = target.business_id
  AND category.name = product_seed.category_name
JOIN brands brand
  ON brand.business_id = target.business_id
  AND brand.name = product_seed.brand_name
WHERE NOT EXISTS (
  SELECT 1
  FROM products existing
  WHERE existing.business_id = target.business_id
    AND existing.code = product_seed.code
);

COMMIT;
