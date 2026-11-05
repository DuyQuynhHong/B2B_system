import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { CreateImportOrderDto } from './create-import-order.dto.js';
import { UpdateImportOrderDto } from './update-import-order.dto.js';
import { ListImportOrdersQueryDto } from './list-import-orders-query.dto.js';
import { CancelImportOrderDto, ImportOrderActionDto } from './import-order-action.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validate = (metatype: new () => object, value: unknown, type: 'body' | 'query' = 'body') =>
  pipe.transform(value, { metatype, type });
const productId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const valid = {
  supplierId: '11111111-1111-4111-8111-111111111111',
  orderDate: '2026-10-26',
  items: [{ productId, quantity: '1.125', unitPrice: '0.0001' }],
};

test('import order DTO accepts exact decimal strings, calendar dates and explicit nullable fields', async () => {
  const dto = (await validate(CreateImportOrderDto, {
    ...valid,
    orderDate: '2024-02-29',
    expectedDate: null,
    note: '  delivery note  ',
  })) as CreateImportOrderDto;

  assert.equal(dto.items[0]!.quantity, '1.125');
  assert.equal(dto.note, 'delivery note');
  assert.equal(dto.expectedDate, null);
  const update = (await validate(UpdateImportOrderDto, {
    expectedDate: null,
    note: null,
  })) as UpdateImportOrderDto;

  assert.equal(update.note, null);
  assert.equal(update.expectedDate, null);
});

test('import order DTO rejects forged fields, duplicate/empty/null lines and invalid decimal formats', async () => {
  for (const field of ['code', 'createdBy', 'status', 'totalAmount']) {
    await assert.rejects(validate(CreateImportOrderDto, { ...valid, [field]: 'forged' }));
  }

  for (const items of [
    [],
    null,
    [null],
    [valid.items[0], { ...valid.items[0], productId: productId.toUpperCase() }],
  ]) {
    await assert.rejects(validate(CreateImportOrderDto, { ...valid, items }));
  }

  for (const quantity of ['0', '0.000', '-1', '1.0001', '1000000000000000', '1e3', 1]) {
    await assert.rejects(
      validate(CreateImportOrderDto, { ...valid, items: [{ ...valid.items[0], quantity }] }),
    );
  }

  for (const unitPrice of ['-1', '1.00001', '1000000000000000', '1e3', 1]) {
    await assert.rejects(
      validate(CreateImportOrderDto, { ...valid, items: [{ ...valid.items[0], unitPrice }] }),
    );
  }

  await assert.rejects(
    validate(CreateImportOrderDto, {
      ...valid,
      items: [{ ...valid.items[0], receivedQuantity: '1' }],
    }),
  );
  await assert.rejects(
    validate(CreateImportOrderDto, {
      ...valid,
      items: Array.from({ length: 501 }, () => valid.items[0]),
    }),
  );
});

test('import order rejects impossible dates, datetime input and null non-nullable patch fields', async () => {
  for (const orderDate of [
    '2026-02-30',
    '2025-02-29',
    '2026-13-01',
    '0000-01-01',
    '2026-10-26T00:00:00Z',
  ]) {
    await assert.rejects(validate(CreateImportOrderDto, { ...valid, orderDate }));
  }

  for (const field of ['supplierId', 'orderDate', 'items']) {
    await assert.rejects(validate(UpdateImportOrderDto, { [field]: null }));
  }

  await assert.rejects(validate(UpdateImportOrderDto, { items: [] }));
});

test('import order list validates bounded pagination, real dates and database status enum', async () => {
  const query = (await validate(
    ListImportOrdersQueryDto,
    { page: '2', keyword: ' IO- ', fromDate: '2026-10-01', toDate: '2026-10-31' },
    'query',
  )) as ListImportOrdersQueryDto;

  assert.equal(query.page, 2);
  assert.equal(query.limit, 20);
  assert.equal(query.keyword, 'IO-');

  for (const value of [
    { page: '1e30' },
    { limit: '101' },
    { status: 'QUOTED' },
    { fromDate: '2026-02-30' },
    { supplierId: 'invalid' },
  ]) {
    await assert.rejects(validate(ListImportOrdersQueryDto, value, 'query'));
  }
});

test('import order actions validate note and require a trimmed cancellation reason', async () => {
  assert.equal(
    (
      (await validate(CancelImportOrderDto, {
        reason: '  Supplier cannot deliver  ',
      })) as CancelImportOrderDto
    ).reason,
    'Supplier cannot deliver',
  );
  await validate(ImportOrderActionDto, {});

  for (const value of [{}, { reason: '   ' }, { reason: null }, { reason: 'x'.repeat(1001) }]) {
    await assert.rejects(validate(CancelImportOrderDto, value));
  }

  await assert.rejects(validate(ImportOrderActionDto, { note: null }));
});
