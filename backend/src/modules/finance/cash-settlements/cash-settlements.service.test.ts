import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CashSettlement, Prisma } from '../../../../generated/prisma/client.js';
import { CashSettlementCalculator } from '../../retail/cash-settlement-calculator.service.js';
import type { RetailCore } from '../../retail/retail-core.service.js';
import type { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Transaction } from '../../retail/retail.types.js';
import { decimal } from '../../retail/retail.validation.js';
import { CashSettlementsService } from './cash-settlements.service.js';

test('today lists all authorized branches and calculates open balances without changing closed balances', async () => {
  const principal: Principal = {
    businessId: 'business',
    userId: 'user',
    sessionId: 'session',
    branchId: null,
    permissions: [],
  };
  const periodStart = new Date(Date.now() - 60_000);
  const periodEnd = new Date(Date.now() + 60_000);
  const openSettlement = {
    id: 'open',
    branchId: 'branch-a',
    status: 'OPEN',
    openingCash: decimal(100_000),
    systemCash: decimal(0),
    periodStart,
    periodEnd,
  } satisfies Partial<CashSettlement>;
  const closedSettlement = {
    ...openSettlement,
    id: 'closed',
    branchId: 'branch-b',
    status: 'CLOSED',
    systemCash: decimal(40_000),
  } satisfies Partial<CashSettlement>;

  const transaction = {
    cashSettlement: {
      findMany: async ({ where }: Prisma.CashSettlementFindManyArgs) => {
        assert.deepEqual(where?.branches, { businessId: 'business', status: 'ACTIVE' });
        const rows = [openSettlement, closedSettlement];

        return rows.filter(({ branchId }) => !where?.branchId || where.branchId === branchId);
      },
      findFirst: async ({ where }: Prisma.CashSettlementFindFirstArgs) => {
        assert.deepEqual(where?.branches, { businessId: 'business' });

        return openSettlement;
      },
    },
    payment: {
      findMany: async ({ where }: Prisma.PaymentFindManyArgs) => {
        assert.equal(where?.branchId, 'branch-a');
        assert.equal(where?.method, 'CASH');

        return [{ amount: decimal(60_000) }];
      },
    },
    refund: { findMany: async () => [{ amount: decimal(15_000) }] },
    cashbookEntry: {
      findMany: async () => [
        { type: 'INCOME', amount: decimal(12_000) },
        { type: 'EXPENSE', amount: decimal(2_000) },
      ],
    },
  };
  const transactions = {
    run: async (
      actor: Principal,
      input: { query?: object; params?: object },
      options: { write: boolean },
      action: (context: unknown, tx: Transaction) => Promise<unknown>,
    ) => {
      assert.equal(options.write, false);

      return action({ principal: actor, ...input }, transaction as unknown as Transaction);
    },
  };
  const core = {
    scope: (model: string, actor: Principal) => {
      assert.equal(model, 'Branch');

      return { businessId: actor.businessId };
    },
  } as unknown as RetailCore;
  const calculator = new CashSettlementCalculator(core);
  const service = new CashSettlementsService(
    transactions as unknown as RetailTransactions,
    calculator,
    core,
  );

  const today = await service.getTodaySettlements(principal, {});
  const detail = await service.getSettlement(principal, openSettlement.id);

  assert.deepEqual(
    today.map(({ branchId, systemCash }) => [branchId, systemCash.toString()]),
    [
      ['branch-a', '155000'],
      ['branch-b', '40000'],
    ],
  );
  assert.equal(detail.systemCash.toString(), '155000');
  assert.equal(openSettlement.systemCash.toString(), '0');
});
