import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigService } from '@nestjs/config';
import type { DataVisibilityService } from '../../common/authorization/data-visibility.service.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { RetailCore } from './retail-core.service.js';
import type { Principal, Transaction } from './retail.types.js';
import { validate } from './retail.validation.js';
import { SubscriptionPolicy } from './subscription-policy.service.js';

test('subscription plan accepts only -1 as an unlimited quota', () => {
  assert.deepEqual(validate('SubscriptionPlan', { maxBranches: -1 }, ['maxBranches']), {
    maxBranches: -1,
  });
  assert.throws(() => validate('SubscriptionPlan', { maxBranches: -2 }, ['maxBranches']));
});

test('unlimited quotas do not reject existing resources or new resources', async () => {
  let countCalls = 0;
  const core = new RetailCore(
    {} as PrismaService,
    {} as DataVisibilityService,
    { get: () => false } as unknown as ConfigService,
  );

  Object.assign(core, {
    entitlement: async () => ({ maxBranches: -1 }),
    model: () => ({
      count: async () => {
        countCalls += 1;

        return 10000;
      },
    }),
  });
  const principal = { businessId: 'business' } as Principal;
  const transaction = {} as Transaction;
  const policy = new SubscriptionPolicy(core, {} as ConfigService);

  await core.quota('Branch', principal, transaction);
  await policy.fits(
    { maxBranches: -1, maxWarehouses: -1, maxProducts: -1, maxEmployees: -1 },
    principal,
    transaction,
  );

  assert.equal(countCalls, 0);
});
