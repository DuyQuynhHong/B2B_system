BEGIN;

UPDATE brands AS brand
SET name = 'DH Kiot Home', updated_at = now()
FROM businesses AS business
WHERE brand.business_id = business.id
  AND business.code = 'FE_DEMO_28BAAEC2'
  AND brand.name = 'iKiot Home';

UPDATE products AS product
SET name = 'Hộp đựng thực phẩm DH Kiot', updated_at = now()
FROM businesses AS business
WHERE product.business_id = business.id
  AND business.code = 'FE_DEMO_28BAAEC2'
  AND product.code = 'SP-HOP-001'
  AND product.name = 'Hộp đựng thực phẩm iKiot';

COMMIT;
