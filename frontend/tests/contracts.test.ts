import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { allowed, createEndpoint, getFeature } from '../src/lib/features';
import { mapDecimal, mapDisplay, mapFormDefaults, mapList, mapPayload } from '../src/lib/mappers';
import { parseApiBaseUrl } from '../src/lib/env';
import { buildFormSchema, loginSchema, resetSchema } from '../src/lib/schemas';
import { parseApiError } from '../src/lib/api/errors';
import type { Feature, FormDefinition } from '../src/lib/types';

const productId = '11111111-1111-4111-8111-111111111111';
const customerId = '22222222-2222-4222-8222-222222222222';

function feature(key: string): Feature {
  const result = getFeature(key);

  assert.ok(result, `Missing ${key}`);

  return result;
}

test('API URL is mandatory, absolute and does not embed credentials', () => {
  assert.throws(() => parseApiBaseUrl(undefined));
  assert.throws(() => parseApiBaseUrl(''));
  assert.throws(() => parseApiBaseUrl('/api/v1'));
  assert.throws(() => parseApiBaseUrl('file:///backend'));
  assert.throws(() => parseApiBaseUrl('https://user:password@example.test/api/v1'));
  assert.throws(() => parseApiBaseUrl('https://example.test/api/v1?token=secret'));
  assert.equal(parseApiBaseUrl('https://example.test/api/v1/'), 'https://example.test/api/v1');
});

test('Decimal display preserves precision for values above safe integer precision', () => {
  assert.equal(mapDecimal('999999999999999.9999', true), '999.999.999.999.999,9999 ₫');
  assert.equal(mapDecimal('12000.0000', true), '12.000 ₫');
  assert.equal(mapDecimal('0.000', false), '0');
  assert.equal(mapDecimal('10.125'), '10,125');
  assert.equal(mapDisplay({ subtotal: '11300000.0000' }, 'subtotal'), '11.300.000 ₫');
  assert.equal(mapDisplay({ price: '12000.0000' }, 'price'), '12.000 ₫');
});

test('PATCH maps only dirty fields, preserves null clears and does not replace lines on note edits', () => {
  const definition: FormDefinition = {
    fields: [
      { key: 'code', label: 'Code', createOnly: true },
      { key: 'note', label: 'Note', nullable: true },
      { key: 'name', label: 'Name', required: true },
    ],
    items: [
      { key: 'productId', label: 'Product' },
      { key: 'quantity', label: 'Quantity' },
    ],
  };
  const result = mapPayload(
    definition,
    {
      values: { code: 'UNCHANGED', note: '', name: 'Keep' },
      items: [{ values: { productId, quantity: '1.000' } }],
    },
    true,
    { values: { note: true } },
  );

  assert.deepEqual(result, { note: null });
  assert.deepEqual(
    mapPayload(definition, { values: { name: 'New' }, items: [] }, true, {
      values: { name: true },
    }),
    { name: 'New' },
  );
});

test('Price list header edit omits lines; explicit line replacement uses the separate action', () => {
  const list = feature('price-lists');

  assert.ok(list.form);
  assert.equal(list.form.editItems, false);
  assert.equal(list.actions?.find((action) => action.key === 'items')?.method, 'PUT');
  assert.deepEqual(
    mapPayload(
      list.form,
      {
        values: { name: 'Changed' },
        items: [{ values: { productId, price: '10.0000', minQuantity: '1' } }],
      },
      true,
      { values: { name: true }, items: [{}] },
    ),
    { name: 'Changed' },
  );
});

test('DTO form mapping reconstructs relation IDs without sending response-only objects', () => {
  const product = feature('products');

  assert.ok(product.form);
  const form = mapFormDefaults(product.form, {
    code: 'P1',
    name: 'Paper',
    category: { id: customerId },
    basePrice: '10.0000',
    unit: 'Box',
  });

  assert.equal(form.values.categoryId, customerId);
  const payload = mapPayload(product.form, form, false);

  assert.equal(payload.categoryId, customerId);
  assert.equal(payload.category, undefined);
});

test('ADMIN has no implicit workflow privilege', () => {
  const order = feature('import-orders');

  assert.equal(
    allowed(order.actions?.find((action) => action.key === 'approve')?.roles, 'ADMIN'),
    false,
  );
  assert.equal(
    allowed(order.actions?.find((action) => action.key === 'approve')?.roles, 'MANAGER'),
    true,
  );
  assert.equal(allowed(feature('product-receipts').createRoles, 'MANAGER'), false);
  assert.equal(allowed(feature('invoices').createRoles, 'ADMIN'), false);
});

test('Delivery and invoice creates use parent-specific routes', () => {
  assert.equal(
    createEndpoint(feature('deliveries'), { salesOrderId: customerId }, 'deliveries'),
    `sales-orders/${customerId}/deliveries`,
  );
  assert.equal(
    createEndpoint(feature('invoices'), { deliveryId: productId }, 'invoices'),
    `deliveries/${productId}/invoices`,
  );
});

test('No invented detail routes or payment creation', () => {
  for (const key of [
    'product-categories',
    'customer-groups',
    'positions',
    'contacts',
    'addresses',
  ]) {
    assert.notEqual(feature(key).detail, true);
  }

  assert.equal(getFeature('payments'), undefined);
  assert.equal(feature('stock-reservations').createRoles, undefined);
});

test('Sales orders require lines unless copied from an accepted quote', () => {
  const order = feature('sales-orders');

  assert.ok(order.form);
  const base = { customerId, shippingAddressId: productId, orderDate: '2026-11-14' };

  assert.equal(buildFormSchema(order.form).safeParse({ values: base, items: [] }).success, false);
  assert.equal(
    buildFormSchema(order.form).safeParse({
      values: { ...base, quotationId: productId },
      items: [],
    }).success,
    true,
  );
});

test('Document validation checks invalid dates, duplicate lines, fractional limits and percentages', () => {
  const quote = feature('quotations');

  assert.ok(quote.form);
  const good = {
    values: { customerId, validFrom: '2026-11-14', validUntil: '2026-11-20' },
    items: [{ values: { productId, quantity: '10.125', taxPercent: '8.00' } }],
  };
  const schema = buildFormSchema(quote.form);

  assert.equal(schema.safeParse(good).success, true);
  assert.equal(
    schema.safeParse({ ...good, values: { ...good.values, validFrom: '2026-02-30' } }).success,
    false,
  );
  assert.equal(schema.safeParse({ ...good, items: [...good.items, ...good.items] }).success, false);
  assert.equal(
    schema.safeParse({
      ...good,
      items: [{ values: { productId, quantity: '0', taxPercent: '101' } }],
    }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ ...good, items: [{ values: { productId, quantity: '1.1234' } }] }).success,
    false,
  );
});

test('Price tiers allow the same product at distinct minimum quantities and reject malformed input without throwing', () => {
  const list = feature('price-lists');

  assert.ok(list.form);
  const good = {
    values: { name: 'Price', startDate: '2026-11-14' },
    items: [
      { values: { productId, price: '1', minQuantity: '1' } },
      { values: { productId, price: '2', minQuantity: '10' } },
    ],
  };

  assert.equal(buildFormSchema(list.form).safeParse(good).success, true);
  assert.equal(
    buildFormSchema(list.form).safeParse({
      ...good,
      items: [{ values: { productId, price: '1', minQuantity: 'abc' } }],
    }).success,
    false,
  );
});

test('Errors preserve backend code and field details, including conflict reasons', () => {
  const error = parseApiError(
    {
      code: 'STOCK_ADJUSTMENT_STALE',
      message: 'stale',
      details: ['items.0.actualQuantity invalid'],
    },
    409,
  );

  assert.equal(error.status, 409);
  assert.match(error.message, /Tồn kho/);
  assert.deepEqual(error.details, ['items.0.actualQuantity invalid']);
});

test('Message-only, paginated and report response formats are mapped', () => {
  assert.equal(
    mapList({
      success: true,
      data: [{ id: productId }],
      meta: { page: 2, limit: 10, total: 11, totalPages: 2 },
    }).totalPages,
    2,
  );
  assert.equal(
    mapList({ success: true, data: { rows: [{ period: '2026-11', amount: '100' }] } }).rows.length,
    1,
  );
  assert.equal(mapList({ success: true, message: 'Done' }).rows.length, 0);
  assert.deepEqual(mapList({ success: true, data: ['ADMIN', 'MANAGER'] }).rows, [
    { role: 'ADMIN' },
    { role: 'MANAGER' },
  ]);
});

test('Auth contracts enforce new-password policy and reset path/body token', () => {
  assert.equal(loginSchema.safeParse({ username: 'abc', password: '12345678' }).success, true);
  assert.equal(
    resetSchema.safeParse({ token: 'x'.repeat(40), newPassword: 'abcdefghijklm' }).success,
    false,
  );
  assert.equal(
    resetSchema.safeParse({ token: 'x'.repeat(40), newPassword: 'Abcdefghi1234' }).success,
    true,
  );
});

test('Raw passwords are preserved, while phone/name and pricing bounds follow backend DTOs', () => {
  const user = feature('users');

  assert.ok(user.form);
  const valid = {
    values: {
      username: 'tester',
      password: ' StrongPassword123 ',
      fullName: 'Test User',
      email: 'test@example.test',
      role: 'SALES',
    },
    items: [],
  };

  assert.equal(buildFormSchema(user.form).safeParse(valid).success, true);
  assert.equal(mapPayload(user.form, valid, false).password, ' StrongPassword123 ');
  assert.equal(
    buildFormSchema(user.form).safeParse({ ...valid, values: { ...valid.values, fullName: 'A' } })
      .success,
    false,
  );
  assert.equal(
    buildFormSchema(user.form).safeParse({ ...valid, values: { ...valid.values, phone: '123' } })
      .success,
    false,
  );
  const pricing = feature('discount-policies');

  assert.ok(pricing.form);
  const base = {
    values: {
      name: 'Discount',
      discountType: 'PERCENTAGE',
      discountValue: '10',
      startDate: '2026-11-14',
    },
    items: [],
  };

  assert.equal(
    buildFormSchema(pricing.form).safeParse({
      ...base,
      values: { ...base.values, discountValue: '00.10' },
    }).success,
    false,
  );
  assert.equal(
    buildFormSchema(pricing.form).safeParse({
      ...base,
      values: { ...base.values, minQuantity: '10', maxQuantity: '5' },
    }).success,
    false,
  );
});

test('Return filters use document timestamps and approval filters require full ISO timestamps', () => {
  const returns = feature('sale-returns').filters ?? [];
  const approvals = feature('approval-requests').filters ?? [];

  assert.ok(returns.some((field) => field.key === 'from'));
  assert.ok(!returns.some((field) => field.key === 'fromDate'));
  assert.equal(approvals.find((field) => field.key === 'from')?.kind, 'timestamp');
  assert.equal(
    buildFormSchema({ fields: approvals }).safeParse({ values: { from: '2026-11-14' }, items: [] })
      .success,
    false,
  );
  assert.equal(
    buildFormSchema({ fields: approvals }).safeParse({
      values: { from: '2026-11-14T00:00:00+07:00' },
      items: [],
    }).success,
    true,
  );
});

test('Frontend source has no explicit TypeScript escape type and pages do not call fetch', () => {
  const visitDirectory = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);

      if (entry.isDirectory()) {
        visitDirectory(path);
      } else if (/\.tsx?$/.test(entry.name)) {
        const code = readFileSync(path, 'utf8');
        const source = ts.createSourceFile(
          path,
          code,
          ts.ScriptTarget.Latest,
          true,
          entry.name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        );
        const inspect = (node: ts.Node) => {
          assert.notEqual(node.kind, ts.SyntaxKind.AnyKeyword, `Forbidden type at ${path}`);

          if (entry.name === 'page.tsx' && ts.isCallExpression(node)) {
            assert.notEqual(node.expression.getText(source), 'fetch', `API call in page: ${path}`);
          }

          ts.forEachChild(node, inspect);
        };

        inspect(source);
      }
    }
  };

  visitDirectory('src');
});
