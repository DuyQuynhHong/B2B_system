import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe, HttpException } from '@nestjs/common';
import {
  CreateStockAdjustmentDto,
  UpdateStockAdjustmentDto,
} from '../inventory/stock-adjustments/stock-adjustment.dto.js';
import { CreateSaleReturnDto } from '../fulfillment/sale-returns/sale-return.dto.js';
import { CreateInvoiceDto, UpdateInvoiceDto } from './invoices/invoice.dto.js';
import { SalesReportQueryDto, InventoryReportQueryDto } from '../reporting/report.dto.js';
import {
  DocumentQueryDto,
  OptionalDocumentReasonDto,
  documentTimestampRange,
} from '../../common/document-query.js';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validate = (metatype: new () => object, value: unknown) =>
  pipe.transform(value, { metatype, type: 'body' });
const invalid = (error: unknown) => error instanceof HttpException && error.getStatus() === 400;
const adjustment = { reason: 'Counted stock', items: [{ productId: id, actualQuantity: '0' }] };
const saleReturn = {
  salesOrderId: id,
  reason: 'Damaged carton',
  items: [{ saleOrderItemId: id, quantity: '1.125', condition: 'RESALABLE' }],
};

test('new document DTOs reject forged fields, invalid nested payloads and duplicate case-insensitive UUIDs with 400', async () => {
  await validate(CreateStockAdjustmentDto, adjustment);
  await validate(CreateSaleReturnDto, saleReturn);

  for (const [dto, body, line] of [
    [CreateStockAdjustmentDto, adjustment, adjustment.items[0]!],
    [CreateSaleReturnDto, saleReturn, saleReturn.items[0]!],
  ] as const) {
    for (const items of [
      [],
      null,
      [null],
      [[]],
      [{ ...line, productId: 123, saleOrderItemId: 123 }],
    ]) {
      await assert.rejects(validate(dto, { ...body, items }), invalid);
    }

    await assert.rejects(validate(dto, { ...body, status: 'APPROVED' }), invalid);
    const duplicate = {
      ...line,
      ...('productId' in line
        ? { productId: id.toUpperCase() }
        : { saleOrderItemId: id.toUpperCase() }),
    };

    await assert.rejects(validate(dto, { ...body, items: [line, duplicate] }), invalid);
  }

  for (const actualQuantity of ['-1', '1.0001', 1, '1e3', '1000000000000000', null]) {
    await assert.rejects(
      validate(CreateStockAdjustmentDto, {
        ...adjustment,
        items: [{ productId: id, actualQuantity }],
      }),
      invalid,
    );
  }

  await assert.rejects(
    validate(CreateStockAdjustmentDto, {
      ...adjustment,
      items: [{ ...adjustment.items[0], systemQuantity: '1' }],
    }),
    invalid,
  );
  await assert.rejects(
    validate(CreateSaleReturnDto, {
      ...saleReturn,
      items: [{ ...saleReturn.items[0], quantity: '0' }],
    }),
    invalid,
  );
  await assert.rejects(validate(UpdateStockAdjustmentDto, { items: null }), invalid);
  await assert.rejects(validate(UpdateStockAdjustmentDto, { reason: null }), invalid);
  await assert.rejects(validate(OptionalDocumentReasonDto, { reason: null }), invalid);
  await validate(OptionalDocumentReasonDto, {});
});

test('invoice/report DTOs require real dates, controlled fields and strict query booleans', async () => {
  await validate(CreateInvoiceDto, { invoiceDate: '2026-11-01', dueDate: '2026-12-01' });
  await assert.rejects(
    validate(CreateInvoiceDto, { invoiceDate: '2026-02-30', dueDate: '2026-12-01' }),
    invalid,
  );
  await assert.rejects(
    validate(CreateInvoiceDto, {
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      totalAmount: '1',
    }),
    invalid,
  );
  await assert.rejects(validate(UpdateInvoiceDto, { invoiceDate: null }), invalid);
  await assert.rejects(validate(SalesReportQueryDto, {}), invalid);
  await assert.rejects(
    validate(SalesReportQueryDto, {
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
      groupBy: 'year',
    }),
    invalid,
  );
  assert.equal((await validate(InventoryReportQueryDto, { lowStock: 'false' })).lowStock, false);
  await assert.rejects(validate(InventoryReportQueryDto, { lowStock: 'yes' }), invalid);
  await assert.rejects(validate(DocumentQueryDto, { from: '2026-02-30' }), invalid);
  await assert.rejects(validate(DocumentQueryDto, { from: '2026-11-01T12:00:00' }), invalid);
});

test('document date filters include the whole Vietnam business day when mixed with timestamps', () => {
  const range = documentTimestampRange('2026-11-01T12:00:00+07:00', '2026-11-01');

  assert.equal(range.gte?.toISOString(), '2026-11-01T05:00:00.000Z');
  assert.equal('lt' in range ? range.lt.toISOString() : undefined, '2026-11-01T17:00:00.000Z');
  assert.throws(() => documentTimestampRange('2026-11-02', '2026-11-01'), invalid);
});
