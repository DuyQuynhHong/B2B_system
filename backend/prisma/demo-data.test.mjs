import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDemoData, DEMO_USERS } from './demo-data.mjs';
import { verifyDemoData } from './demo-verify.mjs';

const makePlan = () => buildDemoData({ passwordHashes: DEMO_USERS.map(() => 'unused-in-fixture') });

test('demo graph balances physical stock, reservations, document totals and invoice allocations', () => {
  const plan = makePlan();
  const report = verifyDemoData(plan.data, plan.warehouse, plan.anchor);

  assert.equal(report.records, 5323);
  assert.equal(report.counts.users, 13);
  assert.equal(report.counts.products, 72);
  assert.equal(report.counts.customers, 36);
  assert.equal(report.invoiceReceivables, '36593251.2000');
  assert.equal(report.overdueReceivables, '11854700.0000');
  assert.equal(new Set(plan.accounts.map((row) => row.role)).size, 7);
});

test('demo identifiers remain stable across reruns and all work with UUID v4 API validation', () => {
  const first = makePlan();
  const second = makePlan();

  for (const [table, rows] of Object.entries(first.data)) {
    assert.deepEqual(
      rows.map((row) => row.id),
      second.data[table].map((row) => row.id),
    );

    for (const row of rows) {
      assert.match(row.id, /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/);
    }
  }
});

test('demo checks reject financial, inventory and cross-customer inconsistencies', () => {
  const mutations = [
    (plan) => {
      plan.data.sales_orders[0].total_amount = '1';
    },
    (plan) => {
      plan.data.import_order_items[0].received_quantity = '0';
    },
    (plan) => {
      plan.data.payment_allocations[0].amount = '1';
    },
    (plan) => {
      plan.data.inventory[0].quantity = '0';
    },
    (plan) => {
      plan.data.inventory[0].reserved_quantity = '999999';
    },
    (plan) => {
      plan.data.invoices[0].customer_id = plan.data.customers[32].id;
    },
    (plan) => {
      plan.data.invoice_items[0].quantity = '9999';
    },
    (plan) => {
      plan.data.deliveries.find((row) => row.status === 'DELIVERED').status = 'PENDING';
    },
  ];

  for (const mutate of mutations) {
    const plan = makePlan();

    mutate(plan);
    assert.throws(() => verifyDemoData(plan.data, plan.warehouse, plan.anchor));
  }
});

test('existing default warehouses are reused without creating a second warehouse', () => {
  const warehouse = {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'EXISTING',
    status: 'ACTIVE',
  };
  const plan = buildDemoData({ passwordHashes: DEMO_USERS.map(() => 'fixture'), warehouse });

  assert.equal(plan.data.warehouses, undefined);
  assert.ok(plan.data.inventory.every((row) => row.warehouse_id === warehouse.id));
  assert.ok(verifyDemoData(plan.data, warehouse, plan.anchor).records > 0);
});
