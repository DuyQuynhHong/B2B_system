import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { businessDate } from '../../common/request-validation.js';
import {
  AvailabilityDto,
  InventoryTransactionsQueryDto,
} from '../inventory/stock/inventory.dto.js';
import { CreateProductReceiptDto } from '../procurement/product-receipts/product-receipt.dto.js';
import { CreateSaleRequestDto } from './sale-requests/sale-request.dto.js';
import { CreateQuotationDto, UpdateQuotationDto } from './quotations/quotation.dto.js';
import {
  ConfirmSalesOrderDto,
  CreateSalesOrderDto,
  UpdateSalesOrderDto,
} from './sales-orders/sales-order.dto.js';
import {
  CreateDeliveryDto,
  DeliverDeliveryDto,
  UpdateDeliveryDto,
} from '../fulfillment/deliveries/delivery.dto.js';
import { calculateSales } from './shared/sales-calculation.js';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validate = (metatype: new () => object, value: unknown, type: 'body' | 'query' = 'body') =>
  pipe.transform(value, { metatype, type });
const quote = {
  customerId: id,
  validFrom: '2026-11-05',
  validUntil: '2026-12-05',
  items: [{ productId: id, quantity: '2.125', discountPercent: '5.25', taxPercent: '8' }],
};
const order = {
  customerId: id,
  shippingAddressId: id,
  orderDate: '2026-11-05',
  items: [{ productId: id, quantity: '2', unitPrice: '100.1234' }],
};

test('sales DTOs reject forged server fields, duplicate products, invalid percentages and nullable required patches', async () => {
  await validate(CreateQuotationDto, quote);
  await validate(CreateSalesOrderDto, order);

  for (const field of ['code', 'createdBy', 'status', 'totalAmount', 'warehouseId']) {
    await assert.rejects(validate(CreateQuotationDto, { ...quote, [field]: id }));
    await assert.rejects(validate(CreateSalesOrderDto, { ...order, [field]: id }));
  }

  await assert.rejects(
    validate(CreateQuotationDto, { ...quote, items: [{ ...quote.items[0], unitPrice: '1' }] }),
  );

  for (const discountPercent of ['-1', '100.01', '1.234', null, 5]) {
    await assert.rejects(
      validate(CreateQuotationDto, { ...quote, items: [{ ...quote.items[0], discountPercent }] }),
    );
  }

  await assert.rejects(
    validate(CreateQuotationDto, {
      ...quote,
      items: [quote.items[0], { ...quote.items[0], productId: id.toUpperCase() }],
    }),
  );

  for (const [dto, fields] of [
    [UpdateQuotationDto, ['validFrom', 'validUntil', 'items']],
    [UpdateSalesOrderDto, ['customerId', 'orderDate', 'shippingAddressId', 'items']],
    [UpdateDeliveryDto, ['shippingAddressId', 'items']],
  ] as const) {
    for (const field of fields) {
      await assert.rejects(validate(dto, { [field]: null }));
    }

    await validate(dto, { note: null });
  }

  await validate(CreateSalesOrderDto, {
    customerId: id,
    shippingAddressId: id,
    orderDate: '2026-11-05',
    quotationId: id,
  });
  await validate(ConfirmSalesOrderDto, { reservationStrategy: 'PARTIAL' });
  await assert.rejects(validate(ConfirmSalesOrderDto, { reservationStrategy: 'ANY' }));
});
test('nested array payloads are rejected before any stock or document service runs', async () => {
  const cases: Array<[new () => object, object]> = [
    [AvailabilityDto, {}],
    [CreateProductReceiptDto, { importOrderId: id, receivedDate: '2026-11-05' }],
    [CreateSaleRequestDto, { requestedByContactId: id, requestedDate: '2026-11-05' }],
    [CreateQuotationDto, quote],
    [CreateSalesOrderDto, order],
    [CreateDeliveryDto, {}],
  ];

  for (const [dto, body] of cases) {
    for (const items of [[[]], [[{ productId: id, quantity: '1' }]], [null]]) {
      await assert.rejects(validate(dto, { ...body, items }), dto.name);
    }
  }
});
test('timestamps use a parsable explicit timezone and Vietnamese business dates cross UTC midnight correctly', async () => {
  for (const timestamp of [
    '2026-11-05T12:00:00+07',
    '2026-11-05T12:00:00,123Z',
    '2026-11-05T12:00:00',
    '2026-02-30T12:00:00Z',
  ]) {
    await assert.rejects(validate(InventoryTransactionsQueryDto, { from: timestamp }, 'query'));
    await assert.rejects(
      validate(DeliverDeliveryDto, { receivedBy: 'Buyer', deliveredAt: timestamp }),
    );
  }

  await validate(DeliverDeliveryDto, {
    receivedBy: 'Buyer',
    deliveredAt: '2026-11-05T12:00:00+07:00',
  });
  assert.equal(
    businessDate(new Date('2026-11-04T17:30:00Z')).toISOString(),
    '2026-11-05T00:00:00.000Z',
  );
  assert.equal(
    businessDate(new Date('2026-11-04T16:59:59Z')).toISOString(),
    '2026-11-04T00:00:00.000Z',
  );
});
test('sales totals round per line, preserve decimal precision and reject money overflow', () => {
  const result = calculateSales([
    {
      productId: id,
      quantity: '2.125',
      unitPrice: '100.1234',
      discountPercent: '5.25',
      taxPercent: '8',
    },
  ]);

  assert.equal(result.totals.subtotal.toFixed(4), '212.7622');
  assert.equal(result.totals.discount_amount.toFixed(4), '11.1700');
  assert.equal(result.totals.tax_amount.toFixed(4), '16.1274');
  assert.equal(result.totals.total_amount.toFixed(4), '217.7196');
  assert.throws(() =>
    calculateSales([
      { productId: id, quantity: '999999999999999.999', unitPrice: '999999999999999.9999' },
    ]),
  );
  assert.throws(() =>
    calculateSales([
      { productId: id, quantity: '1', unitPrice: '1' },
      { productId: id.toUpperCase(), quantity: '1', unitPrice: '1' },
    ]),
  );
});
