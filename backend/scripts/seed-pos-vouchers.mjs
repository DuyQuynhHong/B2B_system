import { Client } from 'pg';

const database = new URL(process.env.DATABASE_URL ?? '');

if (
  !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
  database.pathname !== '/b2b_system'
) {
  throw new Error('This voucher seed targets the local b2b_system database.');
}

const client = new Client({ connectionString: database.toString() });

await client.connect();

try {
  const result = await client.query(`
    WITH catalog AS (
      SELECT b.id AS business_id,
        (SELECT id FROM branches WHERE business_id = b.id AND status = 'ACTIVE' ORDER BY created_at, id LIMIT 1) AS branch_id,
        (SELECT id FROM products WHERE business_id = b.id AND status = 'ACTIVE' ORDER BY created_at, id LIMIT 1) AS product_id
      FROM businesses b
    ), vouchers AS (
      SELECT business_id, NULL::uuid AS branch_id, ARRAY[]::uuid[] AS product_ids,
        'POS-DEMO-10' AS code, 'Demo giảm 10%' AS name, 'PERCENTAGE'::discount_type AS discount_type,
        10 AS discount_value, 20000 AS max_discount, 0 AS minimum, 'ALL'::promotion_scope AS scope, TRUE AS stacking
      FROM catalog WHERE branch_id IS NOT NULL
      UNION ALL
      SELECT business_id, branch_id, ARRAY[]::uuid[], 'POS-DEMO-CN', 'Demo chi nhánh giảm 5.000 đ',
        'FIXED_AMOUNT'::discount_type, 5000, NULL, 20000, 'ALL'::promotion_scope, TRUE
      FROM catalog WHERE branch_id IS NOT NULL
      UNION ALL
      SELECT business_id, NULL::uuid, ARRAY[product_id], 'POS-DEMO-SP', 'Demo sản phẩm giảm 15%',
        'PERCENTAGE'::discount_type, 15, 30000, 100000, 'PRODUCT'::promotion_scope, FALSE
      FROM catalog WHERE branch_id IS NOT NULL AND product_id IS NOT NULL
    )
    INSERT INTO promotions (
      business_id, branch_id, product_ids, code, name, discount_type, discount_value,
      max_discount_amount, min_order_amount, scope, allow_stacking, start_at, end_at
    )
    SELECT business_id, branch_id, product_ids, code, name, discount_type, discount_value,
      max_discount, minimum, scope, stacking, now() - interval '1 day', now() + interval '90 days'
    FROM vouchers
    ON CONFLICT (business_id, code) DO NOTHING
    RETURNING code
  `);

  process.stdout.write(`Created ${result.rowCount} POS demo vouchers.\n`);
} finally {
  await client.end();
}
