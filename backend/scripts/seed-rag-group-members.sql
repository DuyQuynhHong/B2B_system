-- Repeatable group assignments for the existing local ragquanly demo profiles.
CREATE TEMP TABLE rag_group_actor ON COMMIT DROP AS
SELECT u.business_id FROM users u
JOIN businesses b ON b.id = u.business_id
JOIN roles r ON (r.business_id, r.id) = (u.business_id, u.role_id)
WHERE u.username = 'ragquanly' AND b.code = 'BIZ_53B626BA88914635' AND r.code = 'MANAGER';

DO $$
BEGIN
  IF current_database() <> 'b2b_system' OR (SELECT count(*) FROM rag_group_actor) <> 1 THEN
    RAISE EXCEPTION 'Expected the local ragquanly demo tenant';
  END IF;
END $$;

WITH demo_groups AS (
  SELECT g.business_id, g.id, row_number() OVER (ORDER BY g.name_key) - 1 AS n
  FROM crm_catalog_entries g JOIN rag_group_actor USING (business_id)
  WHERE g.kind = 'CUSTOMER_GROUP' AND g.name IN (
    'Khách bán lẻ', 'Đại lý khu vực', 'Doanh nghiệp', 'Nhà hàng và quán cà phê',
    'Khách hàng thân thiết', 'Cửa hàng tiện lợi', 'Khách hàng mới', 'Đối tác phân phối'
  )
), demo_customers AS (
  SELECT c.business_id, c.id, substring(c.code FROM '[0-9]+$')::int AS n
  FROM customers c JOIN rag_group_actor USING (business_id)
  WHERE c.code ~ '^RAG-X-KH-[0-9]{5}$' AND c.status = 'ACTIVE'
)
INSERT INTO customer_group_members (business_id, group_id, customer_id)
SELECT c.business_id, g.id, c.id
FROM demo_customers c JOIN demo_groups g ON g.business_id = c.business_id
  AND (g.n = (c.n - 1) % 8 OR (c.n % 10 = 0 AND g.n = (c.n + 2) % 8))
ON CONFLICT (business_id, group_id, customer_id) DO NOTHING;
