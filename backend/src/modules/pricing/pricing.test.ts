import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import { UpdatePriceListDto, PriceListItemDto } from './price-lists/price-list.dto.js';
import { UpdateDiscountPolicyDto } from './discount-policies/discount-policy.dto.js';
import { PricingResolveItemDto } from './resolve/pricing-resolve.dto.js';
import { PricingResolveService } from './resolve/pricing-resolve.service.js';
import { PriceListsService } from './price-lists/price-lists.service.js';
import { DiscountPoliciesService } from './discount-policies/discount-policies.service.js';

const productId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const customerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const groupId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const hasError = (status: number, code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === status &&
  (error.getResponse() as { code: string }).code === code;

test('pricing updates reject null mandatory columns and preserve nullable fields', async () => {
  for (const [Dto, fields] of [
    [UpdatePriceListDto, ['name', 'startDate']],
    [UpdateDiscountPolicyDto, ['name', 'startDate', 'discountType', 'discountValue']],
  ] as const) {
    assert.equal((await validate(plainToInstance<object, object>(Dto, {}))).length, 0);

    for (const field of fields) {
      assert.ok(
        (await validate(plainToInstance<object, object>(Dto, { [field]: null }))).some(
          (error) => error.property === field,
        ),
      );
    }
  }

  assert.equal(
    (
      await validate(
        plainToInstance(UpdatePriceListDto, {
          endDate: null,
          customerId: null,
          customerGroupId: null,
        }),
      )
    ).length,
    0,
  );
  assert.equal(
    (
      await validate(
        plainToInstance(UpdateDiscountPolicyDto, {
          minQuantity: null,
          maxQuantity: null,
          productId: null,
          endDate: null,
        }),
      )
    ).length,
    0,
  );
  assert.ok(
    (
      await validate(
        plainToInstance(PriceListItemDto, { productId, price: '1', minQuantity: null }),
      )
    ).some((error) => error.property === 'minQuantity'),
  );
});

test('pricing quantities, amounts and dates reject database-invalid values with readable messages', async () => {
  for (const quantity of [
    '0',
    '0.000',
    '-1',
    '1.0001',
    '1000000000000000',
    '0'.repeat(100) + '1',
  ]) {
    const errors = await validate(plainToInstance(PricingResolveItemDto, { productId, quantity }));

    assert.match(
      errors.find((error) => error.property === 'quantity')?.constraints?.matches ?? '',
      /positive decimal string/,
    );
  }

  for (const quantity of ['0.001', '1', '999999999999999.999']) {
    assert.equal(
      (await validate(plainToInstance(PricingResolveItemDto, { productId, quantity }))).length,
      0,
    );
  }

  for (const price of ['-1', '1000000000000000', '1.00001']) {
    const errors = await validate(plainToInstance(PriceListItemDto, { productId, price }));

    assert.match(
      errors.find((error) => error.property === 'price')?.constraints?.matches ?? '',
      /non-negative decimal string/,
    );
  }

  for (const startDate of ['0000-01-01', '2026-02-30', '2026-11-02T00:00:00Z']) {
    assert.ok(
      (await validate(plainToInstance(UpdatePriceListDto, { startDate }))).some(
        (error) => error.property === 'startDate',
      ),
    );
  }
});

test('pricing resolve prioritizes customer tiers and specific discounts, then falls back to base price', async () => {
  const tier = (id: string, audience: object, min: string, price: string) => ({
    id,
    customer_id: null,
    customer_group_id: null,
    ...audience,
    start_date: new Date('2026-01-01'),
    price_list_items: [
      {
        product_id: productId,
        min_quantity: new Prisma.Decimal(min),
        price: new Prisma.Decimal(price),
      },
    ],
  });
  const policy = (id: string, scope: object, discount: string) => ({
    id,
    customer_group_id: null,
    product_id: null,
    ...scope,
    start_date: new Date('2026-01-01'),
    min_quantity: null,
    max_quantity: null,
    discount_type: 'PERCENTAGE',
    discount_value: new Prisma.Decimal(discount),
  });
  let lists = [
    tier('global', {}, '1', '70'),
    tier('group', { customer_group_id: groupId }, '1', '60'),
    tier('customer-small', { customer_id: customerId }, '1', '50'),
    tier('customer-bulk', { customer_id: customerId }, '10', '40'),
  ];
  let policies = [
    policy('general', {}, '50'),
    policy('specific', { product_id: productId, customer_group_id: groupId }, '12.3456'),
  ];
  const prisma = {
    customers: { findFirst: async () => ({ id: customerId, customer_group_id: groupId }) },
    products: { findMany: async () => [{ id: productId, base_price: new Prisma.Decimal('100') }] },
    price_lists: { findMany: async () => lists },
    discount_policies: { findMany: async () => policies },
  } as unknown as PrismaService;
  const service = new PricingResolveService(prisma);
  const request = (quantity: string) =>
    service.resolve({ customerId, items: [{ productId: productId.toUpperCase(), quantity }] });
  const bulk = (await request('10')).items[0]!;

  assert.deepEqual(bulk, {
    productId,
    quantity: '10.000',
    basePrice: '100.0000',
    appliedPrice: '40.0000',
    discountAmount: '4.9382',
    finalUnitPrice: '35.0618',
    priceListId: 'customer-bulk',
    discountPolicyId: 'specific',
  });
  assert.equal((await request('9.999')).items[0]!.priceListId, 'customer-small');
  policies = [policy('capped', {}, '200')];
  assert.equal((await request('10')).items[0]!.finalUnitPrice, '0.0000');
  lists = [];
  policies = [];
  assert.equal((await request('1')).items[0]!.finalUnitPrice, '100.0000');
  await assert.rejects(
    service.resolve({
      customerId,
      items: [
        { productId, quantity: '1' },
        { productId: productId.toUpperCase(), quantity: '1' },
      ],
    }),
    hasError(400, 'PRICING_DUPLICATE_PRODUCT'),
  );
});

test('pricing write services translate concurrency and reference errors but propagate unexpected failures', async () => {
  for (const [code, expected] of [
    ['P2034', 'CONCURRENT_MODIFICATION'],
    ['P2003', 'REFERENCE_CHANGED'],
  ] as const) {
    const prisma = {
      $transaction: async () => {
        throw new Prisma.PrismaClientKnownRequestError('private details', {
          code,
          clientVersion: '7.9.1',
        });
      },
    } as unknown as PrismaService;

    await assert.rejects(
      new PriceListsService(prisma).update('id', {}),
      hasError(409, 'PRICE_LIST_' + expected),
    );
    await assert.rejects(
      new DiscountPoliciesService(prisma).update('id', {}),
      hasError(409, 'DISCOUNT_POLICY_' + expected),
    );
  }

  const unexpected = new Error('unexpected');
  const prisma = {
    $transaction: async () => {
      throw unexpected;
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new PriceListsService(prisma).update('id', {}),
    (error) => error === unexpected,
  );
  await assert.rejects(
    new DiscountPoliciesService(prisma).update('id', {}),
    (error) => error === unexpected,
  );
});

test('pricing merged updates validate dates, audience and discount ranges before writing', async () => {
  const tx = {
    price_lists: {
      findUnique: async () => ({
        customer_id: customerId,
        customer_group_id: null,
        start_date: new Date('2026-01-01'),
        end_date: null,
      }),
    },
    discount_policies: {
      findUnique: async () => ({
        discount_type: 'PERCENTAGE',
        discount_value: new Prisma.Decimal('10'),
        min_quantity: new Prisma.Decimal('5'),
        max_quantity: null,
        start_date: new Date('2026-01-01'),
        end_date: null,
      }),
    },
  };
  const prisma = {
    $transaction: async (callback: (client: typeof tx) => unknown) => callback(tx),
  } as unknown as PrismaService;

  await assert.rejects(
    new PriceListsService(prisma).update('id', { customerGroupId: groupId }),
    hasError(400, 'PRICE_LIST_MULTIPLE_AUDIENCES'),
  );
  await assert.rejects(
    new PriceListsService(prisma).update('id', { endDate: '2025-01-01' }),
    hasError(400, 'PRICE_LIST_INVALID_DATE_RANGE'),
  );
  await assert.rejects(
    new DiscountPoliciesService(prisma).update('id', { discountValue: '101' }),
    hasError(400, 'DISCOUNT_POLICY_INVALID_PERCENTAGE'),
  );
  await assert.rejects(
    new DiscountPoliciesService(prisma).update('id', { maxQuantity: '4' }),
    hasError(400, 'DISCOUNT_POLICY_INVALID_QUANTITY_RANGE'),
  );
});
