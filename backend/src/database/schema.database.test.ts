import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import { PrismaService } from './prisma.service.js';

const expectedTables = [
  'audit_logs',
  'auth_sessions',
  'login_otp_challenges',
  'registration_otp_challenges',
  'password_reset_tokens',
  'businesses',
  'subscription_plans',
  'subscriptions',
  'subscription_payments',
  'permissions',
  'roles',
  'role_permissions',
  'branches',
  'warehouses',
  'users',
  'business_settings',
  'employee_schedules',
  'staff_attendance',
  'staff_schedule_requests',
  'staff_weekly_plans',
  'staff_work_requests',
  'holidays',
  'categories',
  'brands',
  'products',
  'product_images',
  'combos',
  'combo_items',
  'suppliers',
  'support_tickets',
  'supplier_ledger_entries',
  'customers',
  'crm_catalog_entries',
  'customer_group_members',
  'quotations',
  'quotation_items',
  'inventories',
  'purchases',
  'purchase_items',
  'purchase_invoice_scans',
  'stock_transfers',
  'stock_transfer_items',
  'stock_adjustments',
  'stock_adjustment_items',
  'promotions',
  'promotion_branches',
  'orders',
  'pos_payos_checkouts',
  'pos_payos_merchant',
  'order_items',
  'order_item_components',
  'stock_reservations',
  'payments',
  'returns',
  'return_items',
  'refunds',
  'invoices',
  'deliveries',
  'cashbook_entries',
  'cash_settlements',
  'inventory_transactions',
];

test('retail database constraints and NestJS Prisma integration', async (context) => {
  const databaseUrl = process.env.DATABASE_URL;

  assert.ok(databaseUrl, 'Set DATABASE_URL to run database integration tests');
  const target = new URL(databaseUrl);

  assert.ok(['localhost', '127.0.0.1'].includes(target.hostname));
  assert.equal(target.port || '5432', '5432');
  assert.match(target.pathname, /^\/b2b_system(?:_test_[a-z0-9]+)?$/);
  const client = new Client({ connectionString: databaseUrl });

  await client.connect();

  try {
    const tables = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );

    assert.deepEqual(tables.rows.map((row) => row.tablename).sort(), [...expectedTables].sort());
    await client.query('BEGIN');

    const insert = async (table: string, values: Record<string, string | number | Date>) => {
      assert.ok(expectedTables.includes(table));
      const columns = Object.keys(values);

      assert.ok(columns.every((column) => /^[a-z_]+$/.test(column)));
      const result = await client.query<{ id: string }>(
        `INSERT INTO "${table}" (${columns.map((column) => `"${column}"`).join(', ')})
         VALUES (${columns.map((_column, index) => `$${index + 1}`).join(', ')}) RETURNING id`,
        Object.values(values),
      );

      return result.rows[0]!.id;
    };
    const rejects = async (label: string, code: string, action: () => Promise<unknown>) => {
      await context.test(label, async () => {
        await client.query('SAVEPOINT invalid_row');

        try {
          await assert.rejects(
            action,
            (error: unknown) => error instanceof Error && 'code' in error && error.code === code,
          );
        } finally {
          await client.query('ROLLBACK TO SAVEPOINT invalid_row');
          await client.query('RELEASE SAVEPOINT invalid_row');
        }
      });
    };
    const suffix = randomUUID();
    const business = await insert('businesses', { code: `TEST_${suffix}`, name: 'Fixture' });
    const other = await insert('businesses', { code: `OTHER_${suffix}`, name: 'Other tenant' });
    const branch = await insert('branches', { business_id: business, code: 'MAIN', name: 'Main' });
    const warehouse = branch;
    const role = await insert('roles', { business_id: business, code: 'MANAGER', name: 'Manager' });
    const user = await insert('users', {
      business_id: business,
      role_id: role,
      username: 'fixture',
      full_name: 'Fixture',
      password_hash: 'test-fixture-not-a-real-password',
    });
    const category = await insert('categories', { business_id: other, name: 'Foreign' });
    const product = await insert('products', {
      business_id: business,
      code: 'P1',
      name: 'Product',
      unit: 'pcs',
    });
    const combo = await insert('combos', {
      business_id: business,
      code: 'C1',
      name: 'Combo',
      selling_price: 100,
    });

    await rejects('rejects cross-tenant category', '23503', () =>
      insert('products', {
        business_id: business,
        category_id: category,
        code: 'BAD',
        name: 'Bad',
        unit: 'pcs',
      }),
    );
    await rejects('rejects duplicate tenant product code', '23505', () =>
      insert('products', {
        business_id: business,
        code: 'P1',
        name: 'Duplicate',
        unit: 'pcs',
      }),
    );
    await context.test('allows the same product code in different businesses', async () => {
      await insert('products', { business_id: other, code: 'P1', name: 'Other', unit: 'pcs' });
    });
    await rejects('rejects cross-tenant role', '23503', () =>
      insert('users', {
        business_id: other,
        role_id: role,
        username: 'foreign',
        full_name: 'Foreign',
        password_hash: 'fixture',
      }),
    );
    const stock = { business_id: business, warehouse_id: warehouse, product_id: product };

    await insert('inventories', stock);
    await rejects('rejects duplicate warehouse/product stock', '23505', () =>
      insert('inventories', stock),
    );
    await rejects('rejects negative money', '23514', () =>
      insert('products', {
        business_id: business,
        code: 'NEG',
        name: 'Negative',
        unit: 'pcs',
        selling_price: -1,
      }),
    );
    await rejects('rejects NaN money', '23514', () =>
      insert('products', {
        business_id: business,
        code: 'NAN',
        name: 'NaN',
        unit: 'pcs',
        selling_price: 'NaN',
      }),
    );
    await rejects('rejects zero combo quantity', '23514', () =>
      insert('combo_items', {
        business_id: business,
        combo_id: combo,
        product_id: product,
        quantity: 0,
      }),
    );
    await rejects('rejects transfer to the source warehouse', '23514', () =>
      insert('stock_transfers', {
        business_id: business,
        source_warehouse_id: warehouse,
        target_warehouse_id: warehouse,
        created_by: user,
        code: 'T1',
        transfer_date: '2026-11-20',
      }),
    );
    const now = new Date();
    const promotion = await insert('promotions', {
      business_id: business,
      code: 'SALE10',
      name: 'Sale',
      discount_type: 'PERCENTAGE',
      discount_value: 10,
      start_at: now,
      end_at: new Date(now.getTime() + 86400000),
    });
    const orderValues = { business_id: business, branch_id: branch, created_by: user };
    const order = await insert('orders', {
      ...orderValues,
      warehouse_id: warehouse,
      code: 'O1',
      subtotal: 100,
      total_amount: 90,
      promotion_id: promotion,
      promotion_code: 'SALE10',
      promotion_discount_type: 'PERCENTAGE',
      promotion_discount_value: 10,
      promotion_discount_amount: 10,
    });
    const otherOrder = await insert('orders', { ...orderValues, code: 'O2' });

    await rejects('requires warehouse before confirming order', '23514', () =>
      insert('orders', {
        ...orderValues,
        code: 'NO_WH',
        status: 'CONFIRMED',
      }),
    );
    await rejects('rejects incorrect order total', '23514', () =>
      insert('orders', {
        ...orderValues,
        code: 'BAD_TOTAL',
        subtotal: 100,
        total_amount: 101,
      }),
    );
    const lineValues = {
      business_id: business,
      order_id: order,
      item_type: 'PRODUCT',
      product_id: product,
      item_code: 'P1',
      item_name: 'Product',
      unit: 'pcs',
      quantity: 1,
      unit_price: 100,
      cost_price: 60,
      line_total: 100,
    };
    const line = await insert('order_items', lineValues);

    await rejects('rejects item containing both product and combo', '23514', () =>
      insert('order_items', {
        ...lineValues,
        combo_id: combo,
      }),
    );
    await context.test('promotion updates preserve the order snapshot', async () => {
      await client.query('UPDATE promotions SET discount_value = 20 WHERE id = $1', [promotion]);
      const result = await client.query(
        'SELECT promotion_discount_value, total_amount FROM orders WHERE id = $1',
        [order],
      );

      assert.equal(result.rows[0].promotion_discount_value, '10.0000');
      assert.equal(result.rows[0].total_amount, '90.0000');
    });
    const returned = await insert('returns', {
      business_id: business,
      order_id: otherOrder,
      warehouse_id: warehouse,
      created_by: user,
      code: 'R1',
      reason: 'Fixture',
    });

    await rejects('rejects return referencing another order item', '23503', () =>
      insert('return_items', {
        business_id: business,
        return_id: returned,
        order_id: otherOrder,
        order_item_id: line,
        quantity: 1,
        condition: 'RESALABLE',
        refund_amount: 90,
      }),
    );
    const payment = {
      ...orderValues,
      order_id: order,
      method: 'CASH',
      amount: 90,
      received_amount: 100,
      change_amount: 10,
      status: 'COMPLETED',
      idempotency_key: `pay-${suffix}`,
    };

    await insert('payments', payment);
    await rejects('rejects duplicate payment key', '23505', () => insert('payments', payment));
    await rejects('rejects incorrect change', '23514', () =>
      insert('payments', {
        ...payment,
        change_amount: 11,
        idempotency_key: `bad-pay-${suffix}`,
      }),
    );
    await context.test(
      'allows zero counted stock and calculates adjustment difference',
      async () => {
        const adjustment = await insert('stock_adjustments', {
          business_id: business,
          warehouse_id: warehouse,
          created_by: user,
          code: 'A1',
          reason: 'Count',
        });
        const item = await insert('stock_adjustment_items', {
          business_id: business,
          adjustment_id: adjustment,
          product_id: product,
          system_quantity: 100,
          actual_quantity: 0,
          inventory_version: 0,
        });
        const result = await client.query(
          'SELECT difference FROM stock_adjustment_items WHERE id = $1',
          [item],
        );

        assert.equal(result.rows[0].difference, '-100.000');
      },
    );
    const movement = {
      ...stock,
      created_by: user,
      type: 'SALE_OUT',
      quantity: -1,
      reference_type: 'ORDER',
      reference_id: order,
      reference_item_id: line,
      operation_key: `sale-${suffix}`,
    };

    await insert('inventory_transactions', movement);
    await rejects('rejects duplicate inventory posting key', '23505', () =>
      insert('inventory_transactions', movement),
    );
    await rejects('requires negative outbound stock movement', '23514', () =>
      insert('inventory_transactions', {
        ...movement,
        quantity: 1,
        operation_key: `bad-sale-${suffix}`,
      }),
    );
    await context.test('calculates cash settlement difference', async () => {
      const settlement = await insert('cash_settlements', {
        business_id: business,
        branch_id: branch,
        user_id: user,
        code: 'CS1',
        settlement_date: '2026-11-20',
        period_start: now,
        period_end: new Date(now.getTime() + 28800000),
        system_cash: 90,
        actual_cash: 85,
      });
      const result = await client.query('SELECT difference FROM cash_settlements WHERE id = $1', [
        settlement,
      ]);

      assert.equal(result.rows[0].difference, '-5.0000');
    });
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }

  await context.test('NestJS resolves PrismaService and queries typed models', async () => {
    const module = await Test.createTestingModule({
      providers: [
        { provide: ConfigService, useValue: new ConfigService({ DATABASE_URL: databaseUrl }) },
        PrismaService,
      ],
    }).compile();

    try {
      await module.init();
      const prisma = module.get(PrismaService);

      assert.equal(await prisma.business.count({ where: { code: { startsWith: 'TEST_' } } }), 0);
      assert.ok(Number.isInteger(await prisma.product.count()));
      assert.ok(Number.isInteger(await prisma.order.count()));

      // Compare to PostgreSQL's epoch, not only the adapter's decoded Date:
      // a non-UTC session can otherwise hide the same offset on write and read.
      const expectedInstant = new Date('2026-11-21T00:15:00.123Z');
      const [timestamp] = await prisma.$queryRaw<{ instant: Date; epoch: string }[]>`
        SELECT ${expectedInstant}::timestamptz AS instant,
          (extract(epoch FROM ${expectedInstant}::timestamptz) * 1000)::text AS epoch
      `;

      assert.ok(timestamp);
      assert.equal(timestamp.instant.getTime(), expectedInstant.getTime());
      assert.equal(Number(timestamp.epoch), expectedInstant.getTime());
    } finally {
      await module.close();
    }
  });
});
