import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import {
  AvailabilityDto,
  InventoryQueryDto,
  InventoryTransactionsQueryDto,
} from './stock/inventory.dto.js';
import {
  CreateProductReceiptDto,
  UpdateProductReceiptDto,
} from '../procurement/product-receipts/product-receipt.dto.js';
import {
  CreateSaleRequestDto,
  UpdateSaleRequestDto,
} from '../sales/sale-requests/sale-request.dto.js';
import { EmptyActionDto } from '../../common/request-validation.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validate = (metatype: new () => object, value: unknown, type: 'body' | 'query' = 'body') =>
  pipe.transform(value, { metatype, type });
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const item = { productId: id, quantity: '1.125' };
const receipt = {
  importOrderId: id,
  receivedDate: '2026-11-03',
  items: [{ importOrderItemId: id, quantity: '1.125' }],
};
const request = { requestedByContactId: id, requestedDate: '2026-11-03', items: [item] };

test('stock query parses false explicitly and bounds pagination without truthy string conversion', async () => {
  const query = (await validate(
    InventoryQueryDto,
    { page: '2', lowStock: 'false', keyword: ' Paper ' },
    'query',
  )) as InventoryQueryDto;

  assert.equal(query.lowStock, false);
  assert.equal(query.page, 2);
  assert.equal(query.keyword, 'Paper');

  for (const body of [{ lowStock: '1' }, { page: '1e30' }, { limit: '101' }, { warehouseId: id }]) {
    await assert.rejects(validate(InventoryQueryDto, body, 'query'));
  }
});

test('inventory transaction dates allow dates and datetimes while rejecting invalid PostgreSQL years', async () => {
  await validate(
    InventoryTransactionsQueryDto,
    { from: '2026-11-03', to: '2026-11-03T23:59:59+07:00' },
    'query',
  );

  for (const from of ['0000-01-01', '2026-02-30', '2026', '2026-W45']) {
    await assert.rejects(validate(InventoryTransactionsQueryDto, { from }, 'query'));
  }
});

test('availability rejects nonpositive or imprecise decimal quantities, duplicate products and forged fields', async () => {
  await validate(AvailabilityDto, { items: [item] });

  for (const quantity of ['0', '-1', '0.000', '1.0001', '1e3', '1000000000000000', null, 1]) {
    await assert.rejects(validate(AvailabilityDto, { items: [{ ...item, quantity }] }));
  }

  for (const items of [[], [null], null, [item, { ...item, productId: id.toUpperCase() }]]) {
    await assert.rejects(validate(AvailabilityDto, { items }));
  }

  await assert.rejects(validate(AvailabilityDto, { items: [item], warehouseId: id }));
});

test('receipts reject server-owned fields and invalid dates and allow only explicit nullable notes', async () => {
  await validate(CreateProductReceiptDto, receipt);

  for (const field of ['code', 'status', 'warehouseId', 'receivedBy']) {
    await assert.rejects(validate(CreateProductReceiptDto, { ...receipt, [field]: id }));
  }

  for (const receivedDate of ['2026-02-30', '0000-01-01', '2026-11-03T00:00:00Z']) {
    await assert.rejects(validate(CreateProductReceiptDto, { ...receipt, receivedDate }));
  }

  for (const field of ['importOrderId', 'receivedDate', 'items']) {
    await assert.rejects(validate(UpdateProductReceiptDto, { [field]: null }));
  }

  await assert.rejects(
    validate(CreateProductReceiptDto, {
      ...receipt,
      items: [receipt.items[0], { ...receipt.items[0], importOrderItemId: id.toUpperCase() }],
    }),
  );
  await validate(UpdateProductReceiptDto, {
    note: null,
    items: [{ ...receipt.items[0], note: null }],
  });
  await assert.rejects(validate(EmptyActionDto, { status: 'POSTED' }));
});

test('sale request DTO preserves decimal quantities and rejects null required updates and duplicate products', async () => {
  await validate(CreateSaleRequestDto, request);
  await validate(UpdateSaleRequestDto, { note: null });

  for (const field of ['requestedByContactId', 'requestedDate', 'items']) {
    await assert.rejects(validate(UpdateSaleRequestDto, { [field]: null }));
  }

  await assert.rejects(validate(CreateSaleRequestDto, { ...request, customerId: id }));
  await assert.rejects(
    validate(CreateSaleRequestDto, {
      ...request,
      items: [item, { ...item, productId: id.toUpperCase() }],
    }),
  );
  await assert.rejects(validate(UpdateSaleRequestDto, { items: [] }));
});
