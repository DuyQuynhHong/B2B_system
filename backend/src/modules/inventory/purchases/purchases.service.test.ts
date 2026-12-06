import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConflictException } from '@nestjs/common';
import { ReportsService } from '../../reporting/reports/reports.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { PurchasesService } from './purchases.service.js';

test('a short receipt closes the purchase and posts actual stock and debt once', async () => {
  const principal: Principal = {
    businessId: 'business',
    userId: 'user',
    sessionId: 'session',
    branchId: null,
    permissions: [],
  };
  const document = {
    id: 'purchase',
    code: 'PN001',
    status: 'IN_TRANSIT',
    warehouseId: 'warehouse',
    supplierId: 'supplier',
    documentDiscountAmount: '0',
    subtotal: '100000',
    totalAmount: '100000',
    receivedAmount: '',
  };
  const item = {
    id: 'item',
    productId: 'product',
    quantity: '10',
    receivedQuantity: '',
    unitPrice: '10000',
    discountAmount: '0',
    taxAmount: '0',
  };
  const stock: string[] = [];
  const ledger: string[] = [];
  const transaction = {
    purchaseItem: {
      update: async ({ data }: { data: { receivedQuantity: unknown } }) => {
        item.receivedQuantity = String(data.receivedQuantity);
      },
    },
    purchase: {
      update: async ({ data }: { data: { status: string; receivedAmount: unknown } }) => {
        document.status = data.status;
        document.receivedAmount = String(data.receivedAmount);
      },
    },
    supplierLedgerEntry: {
      aggregate: async () => ({ _sum: { amount: null } }),
      create: async ({ data }: { data: { amount: unknown } }) => {
        ledger.push(String(data.amount));
      },
    },
  };
  const transactions = {
    run: async (
      actor: Principal,
      input: object,
      _options: unknown,
      action: (context: unknown, tx: unknown) => Promise<unknown>,
    ) => action({ principal: actor, ...input }, transaction),
  };
  const core = {
    get: async () => document,
    assertState: (row: typeof document, statuses: string[]) => {
      assert.ok(statuses.includes(row.status));
    },
    move: async (
      _actor: Principal,
      _tx: unknown,
      _warehouse: string,
      _product: string,
      quantity: unknown,
    ) => {
      stock.push(String(quantity));
    },
  };
  const stockDocuments = {
    items: async () => [item],
    recalculatePurchaseTotals: async () => document,
    detail: async () => ({ ...document, items: [{ ...item }] }),
  };
  const purchases = new PurchasesService(
    transactions as never,
    core as never,
    stockDocuments as never,
  );
  const receipt = { items: [{ itemId: item.id, quantity: '6' }] };
  const completed: Row = await purchases.completePurchase(principal, document.id, receipt);

  assert.equal(completed.status, 'COMPLETED');
  assert.equal(completed.receivedAmount, '60000');
  assert.deepEqual(await purchases.completePurchase(principal, document.id, receipt), completed);
  await assert.rejects(
    purchases.completePurchase(principal, document.id, {
      items: [{ itemId: item.id, quantity: '4' }],
    }),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  );
  assert.deepEqual(stock, ['6']);
  assert.deepEqual(ledger, ['60000']);

  const reportCalculator = {
    withoutDates: (query: object) => query,
    load: async () => [document],
    valueGroups: () => [],
  };
  const reports = new ReportsService(
    transactions as never,
    core as never,
    reportCalculator as never,
  );
  const report = await reports.getPurchasesReport(principal, {});

  assert.equal(String(report.total), '100000');
  assert.equal(String(report.receivedTotal), '60000');
});
