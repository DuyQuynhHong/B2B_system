import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { decimal } from '../../retail/retail.validation.js';
import { CreatePromotionDto } from './promotions.dto.js';
import type { PromotionQueryDto } from './promotions.query.dto.js';
import { PromotionsService } from './promotions.service.js';

test('promotion form payload passes the strict HTTP whitelist', async () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    transformOptions: { enableImplicitConversion: false },
  });
  const payload = {
    name: 'Giảm giá mùa hè',
    description: null,
    discountType: 'PERCENTAGE',
    discountValue: '15',
    maxDiscountAmount: '100000',
    minOrderAmount: '500000',
    scope: 'CATEGORY',
    branchId: null,
    categoryId: 'fcbf1b0d-332d-4af6-95ed-807141dca7bb',
    allowStacking: false,
    usageLimit: 100,
    perCustomerLimit: 2,
    startAt: '2026-11-21T00:00:00.000+07:00',
    endAt: '2026-11-30T23:59:59.999+07:00',
  };
  const result = await pipe.transform(payload, { type: 'body', metatype: CreatePromotionDto });

  assert.deepEqual({ ...result }, payload);
});

test('percentage promotion respects the maximum discount amount', () => {
  const rules = new CatalogRules({} as never, {} as never);
  const discount = rules.promotionDiscount(
    {
      status: 'ACTIVE',
      startAt: '2000-01-01T00:00:00.000Z',
      endAt: '2100-01-01T00:00:00.000Z',
      minOrderAmount: '0',
      discountType: 'PERCENTAGE',
      discountValue: '20',
      maxDiscountAmount: '100000',
    },
    decimal('1000000'),
  );

  assert.equal(discount.toString(), '100000');
});

test('promotion runtime states become date-aware database filters', async () => {
  const principal: Principal = {
    sessionId: 'session-id',
    userId: 'user-id',
    businessId: 'business-id',
    branchId: null,
    permissions: [],
  };
  const calls: unknown[][] = [];
  const transaction = {};
  const transactions = {
    run: async (
      currentPrincipal: Principal,
      request: { query: PromotionQueryDto },
      _options: unknown,
      handler: (
        context: { principal: Principal; query: PromotionQueryDto },
        currentTransaction: object,
      ) => Promise<unknown>,
    ) => handler({ principal: currentPrincipal, query: request.query }, transaction),
  };
  const core = {
    list: (...args: unknown[]) => {
      calls.push(args);

      return Promise.resolve(
        new PaginatedResult([], { page: 1, limit: 10, total: 0, totalPages: 0 }),
      );
    },
  };
  const service = new PromotionsService(transactions as never, core as never, {} as never);

  await service.listPromotions(principal, { page: 1, limit: 10, state: 'RUNNING' });
  await service.listPromotions(principal, { page: 1, limit: 10, state: 'UPCOMING' });
  await service.listPromotions(principal, { page: 1, limit: 10, state: 'EXPIRED' });
  await service.listPromotions(principal, { page: 1, limit: 10, state: 'INACTIVE' });
  await service.listPromotions(principal, { page: 1, limit: 10, branchId: 'branch-a' });

  const passedQueries = calls.map((call) => call[2] as Record<string, unknown>);
  const filters = calls.map((call) => call[3] as Record<string, unknown>);

  assert.ok(passedQueries.every((query) => !('state' in query)));
  assert.deepEqual(filters[0]?.status, 'ACTIVE');
  assert.ok((filters[0]?.startAt as { lte?: unknown }).lte instanceof Date);
  assert.ok((filters[0]?.endAt as { gt?: unknown }).gt instanceof Date);
  assert.deepEqual(filters[1]?.status, 'ACTIVE');
  assert.ok((filters[1]?.startAt as { gt?: unknown }).gt instanceof Date);
  assert.deepEqual(filters[2]?.status, 'ACTIVE');
  assert.ok((filters[2]?.endAt as { lte?: unknown }).lte instanceof Date);
  assert.deepEqual(filters[3], { status: 'INACTIVE' });
  assert.equal((calls[4]?.[1] as Principal).branchId, 'branch-a');
  assert.ok(!('branchId' in passedQueries[4]!));
  assert.throws(() =>
    service.listPromotions(
      { ...principal, branchId: 'branch-a' },
      { page: 1, limit: 10, branchId: 'branch-b' },
    ),
  );
  assert.throws(() =>
    service.listPromotions({ ...principal, warehouseId: 'warehouse-a' }, { page: 1, limit: 10 }),
  );
});
