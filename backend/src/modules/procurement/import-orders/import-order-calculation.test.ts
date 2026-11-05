import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { calculateImportOrder } from './import-order-calculation.js';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const hasCode = (code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === 400 &&
  (error.getResponse() as { code: string }).code === code;

test('import order rounds each line half-up to four places and sums rounded amounts exactly', () => {
  const result = calculateImportOrder([
    { productId: first, quantity: '0.001', unitPrice: '0.15' },
    { productId: second, quantity: '0.001', unitPrice: '0.15' },
  ]);

  assert.deepEqual(
    result.lines.map((line) => line.total_amount.toString()),
    ['0.0002', '0.0002'],
  );
  assert.equal(result.totalAmount.toString(), '0.0004');
  const precise = calculateImportOrder([
    { productId: first, quantity: '1', unitPrice: '999999999999999.9999' },
  ]);

  assert.equal(precise.totalAmount.toString(), '999999999999999.9999');
});

test('import order rejects empty/duplicate lines and both line and aggregate money overflow', () => {
  assert.throws(() => calculateImportOrder([]), hasCode('IMPORT_ORDER_ITEMS_REQUIRED'));
  assert.throws(
    () =>
      calculateImportOrder([
        { productId: first, quantity: '1', unitPrice: '1' },
        { productId: first.toUpperCase(), quantity: '2', unitPrice: '1' },
      ]),
    hasCode('IMPORT_ORDER_DUPLICATE_PRODUCT'),
  );
  assert.throws(
    () =>
      calculateImportOrder([
        { productId: first, quantity: '2', unitPrice: '999999999999999.9999' },
      ]),
    hasCode('IMPORT_ORDER_AMOUNT_OVERFLOW'),
  );
  assert.throws(
    () =>
      calculateImportOrder([
        { productId: first, quantity: '1', unitPrice: '500000000000000' },
        { productId: second, quantity: '1', unitPrice: '500000000000000' },
      ]),
    hasCode('IMPORT_ORDER_AMOUNT_OVERFLOW'),
  );
});
