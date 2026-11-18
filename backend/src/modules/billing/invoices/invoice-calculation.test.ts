import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allocateInvoice,
  type PriorInvoiceLine,
  type InvoiceSourceLine,
} from './invoice-calculation.js';
import { SalesDecimal as Decimal } from '../../sales/shared/sales-calculation.js';

const source: InvoiceSourceLine = {
  id: 'line',
  productId: 'product',
  quantity: '3',
  unitPrice: '100.1234',
  discountAmount: '15.0185',
  totalAmount: '308.1798',
};
const delivery = (quantity = '1') => [{ id: 'delivery', saleOrderItemId: 'line', quantity }];
const prior = (result: ReturnType<typeof allocateInvoice>): PriorInvoiceLine[] =>
  result.lines.map((line) => ({
    saleOrderItemId: 'line',
    quantity: line.quantity,
    discountAmount: line.discount_amount,
    taxAmount: line.tax_amount,
    totalAmount: line.total_amount,
  }));

test('split invoices reconcile exactly to order snapshots and preserve remainders after void/reissue', () => {
  const first = allocateInvoice([source], delivery(), []);
  const second = allocateInvoice([source], delivery(), prior(first));
  const last = allocateInvoice([source], delivery(), [...prior(first), ...prior(second)]);
  const total = (field: keyof typeof first.totals) =>
    [first, second, last]
      .reduce((sum, invoice) => sum.plus(invoice.totals[field]), new Decimal(0))
      .toFixed(4);

  assert.equal(total('subtotal'), '300.3702');
  assert.equal(total('discount_amount'), '15.0185');
  assert.equal(total('tax_amount'), '22.8281');
  assert.equal(total('total_amount'), source.totalAmount);

  const reissued = allocateInvoice([source], delivery(), [...prior(second), ...prior(last)]);

  assert.equal(reissued.totals.total_amount.toFixed(4), first.totals.total_amount.toFixed(4));
  assert.equal(reissued.totals.discount_amount.toFixed(4), first.totals.discount_amount.toFixed(4));
  assert.throws(() =>
    allocateInvoice([source], delivery(), [...prior(first), ...prior(second), ...prior(last)]),
  );
});

test('tiny discounted deliveries never become negative and the last batch takes the exact remainder', () => {
  const tiny = {
    ...source,
    quantity: '17',
    unitPrice: '0.0001',
    discountAmount: '0.0016',
    totalAmount: '0.0002',
  };
  const used: PriorInvoiceLine[] = [];
  let total = new Decimal(0);
  let discount = new Decimal(0);
  let tax = new Decimal(0);

  for (let i = 0; i < 17; i++) {
    const result = allocateInvoice([tiny], delivery(), used);

    assert.ok(result.totals.total_amount.gte(0));
    assert.ok(result.totals.subtotal.gte(result.totals.discount_amount));
    used.push(...prior(result));
    total = total.plus(result.totals.total_amount);
    discount = discount.plus(result.totals.discount_amount);
    tax = tax.plus(result.totals.tax_amount);
  }

  assert.equal(total.toFixed(4), '0.0002');
  assert.equal(discount.toFixed(4), '0.0016');
  assert.equal(tax.toFixed(4), '0.0001');
});

test('invoice allocation rejects mismatched delivery lines, invalid snapshots and previously overallocated money', () => {
  assert.throws(() => allocateInvoice([source], [], []));
  assert.throws(() => allocateInvoice([source], [...delivery(), ...delivery()], []));
  assert.throws(() => allocateInvoice([], delivery(), []));
  assert.throws(() => allocateInvoice([source], delivery('4'), []));
  assert.throws(() => allocateInvoice([source], delivery('0'), []));
  assert.throws(() => allocateInvoice([{ ...source, discountAmount: '999' }], delivery(), []));
  assert.throws(() =>
    allocateInvoice([source], delivery(), [
      {
        saleOrderItemId: 'line',
        quantity: '1',
        discountAmount: '16',
        taxAmount: '0',
        totalAmount: '0',
      },
    ]),
  );
});
