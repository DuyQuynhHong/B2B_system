import { HttpException, ValidationPipe } from '@nestjs/common';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { OrderWorkflow } from '../../retail/order-workflow.service.js';
import type { CatalogRules } from '../../retail/catalog-rules.service.js';
import type { PaymentProcessor } from '../../retail/payment-processor.service.js';
import type { RetailCore } from '../../retail/retail-core.service.js';
import type { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Transaction } from '../../retail/retail.types.js';
import { CheckoutPosOrderDto, PayosPosOrderDto, PreviewPosVouchersDto } from './pos.dto.js';
import { PosService } from './pos.service.js';

const productId = randomUUID();

test('POS HTTP cart rejects posted unit prices and totals in cash, QR and voucher endpoints', async () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
  const cart = {
    branchId: randomUUID(),
    warehouseId: randomUUID(),
    items: [{ productId, quantity: '1' }],
  };

  for (const [metatype, payload] of [
    [
      CheckoutPosOrderDto,
      { ...cart, requestId: randomUUID(), expectedTotal: '20000', receivedAmount: '20000' },
    ],
    [PayosPosOrderDto, { ...cart, requestId: randomUUID(), expectedTotal: '20000' }],
    [PreviewPosVouchersDto, cart],
  ] as const) {
    const body = { type: 'body', metatype } as const;

    await pipe.transform(payload, body);
    await assert.rejects(pipe.transform({ ...payload, totalAmount: '1' }, body), HttpException);
    await assert.rejects(
      pipe.transform({ ...payload, items: [{ ...cart.items[0], unitPrice: '1' }] }, body),
      HttpException,
    );
  }
});

test('shared order workflow rejects POS price overrides and unauthorized line discounts', async () => {
  const workflow = new OrderWorkflow({} as RetailCore, {} as CatalogRules, {} as PaymentProcessor);
  const principal = { permissions: ['pos.write', 'pos.pay'] } as Principal;
  const tx = {} as Transaction;
  const order = { channel: 'POS' };
  const line = { productId, quantity: '1' };

  await assert.rejects(
    workflow.line(order, { ...line, unitPrice: '1' }, principal, tx),
    (error) => {
      return error instanceof HttpException && error.getStatus() === 400;
    },
  );
  await assert.rejects(
    workflow.line(order, { ...line, discountAmount: '1' }, principal, tx),
    (error) => {
      return error instanceof HttpException && error.getStatus() === 403;
    },
  );
});

test('cash checkout stops before charging when the client quote differs from the server total', async () => {
  const id = randomUUID();
  const order = { id, channel: 'POS', status: 'DRAFT', totalAmount: '1' };
  const core = {
    get: () => Promise.resolve(order),
    assertState: () => undefined,
  } as unknown as RetailCore;
  const workflow = {
    calculate: () => Promise.resolve({ ...order, totalAmount: '20000' }),
  } as unknown as OrderWorkflow;
  const pos = new PosService({} as RetailTransactions, core, workflow, {} as PaymentProcessor);

  await assert.rejects(
    pos.completePayment({} as Principal, id, { expectedTotal: '1' }, {} as Transaction),
    (error) => error instanceof HttpException && error.getStatus() === 409,
  );
});
