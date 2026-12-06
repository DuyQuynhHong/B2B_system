import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigService } from '@nestjs/config';
import type { RetailCore } from '../../retail/retail-core.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { ManagementAssistant } from './management-assistant.service.js';
import { ManagementAttention, type AttentionContext } from './management-attention.service.js';

const district1 = { id: 'q1', name: 'Chi nhánh Quận 1', code: 'CN-Q1' };
const district7 = { id: 'q7', name: 'Chi nhánh Quận 7', code: 'CN-Q7' };
const district3 = { id: 'q3', name: 'Chi nhánh Quận 3', code: 'CN-Q3' };
const principal = {
  roleCode: 'MANAGER',
  permissions: ['branches.read', 'warehouses.read'],
} as Principal;
const context = {
  asOf: '2026-12-04T10:00:00.000Z',
  locationId: district1.id,
  locationKind: 'branches',
  kind: 'deliveries',
  page: 2,
} satisfies AttentionContext;
const followup = 'Còn chi nhánh kia thì sao?';
const comparison = 'So sánh hai chi nhánh đó giúp tôi';
const listLeader = 'Liệt kê vận đơn chậm của chi nhánh có nhiều hơn';

function assistant(visibleBranches: (typeof district1)[]) {
  const scope = { businessId: 'demo-business' };
  const core = {
    scope: () => scope,
    prisma: {
      branch: {
        findMany: async ({ where }: { where: unknown }) => {
          assert.deepEqual(where, { AND: [scope, { status: 'ACTIVE' }] });

          return visibleBranches;
        },
      },
      warehouse: {
        findMany: async () => [{ id: 'warehouse', name: 'Kho Trung tâm', code: 'KHO-TT' }],
      },
    },
  } as unknown as RetailCore;
  const attention = {
    compare: async (
      _principal: Principal,
      first: (typeof visibleBranches)[number],
      second: (typeof visibleBranches)[number],
    ) => ({ status: 'answered', text: `${first.name} và ${second.name}` }),
    page: async (
      _principal: Principal,
      cursor: AttentionContext,
      kind: AttentionContext['kind'],
      page: number,
      location: (typeof visibleBranches)[number],
    ) => ({
      status: 'answered',
      text: location.name,
      attention: { ...cursor, kind, page },
    }),
    read: async (_principal: Principal, location: Parameters<ManagementAttention['read']>[1]) => {
      assert.ok(location);

      return {
        status: 'answered',
        text: location.name,
        attention: { asOf: context.asOf, locationId: location.id, locationKind: location.kind },
      };
    },
  } as unknown as ManagementAttention;

  return new ManagementAssistant(
    core,
    {} as never,
    {} as never,
    {} as never,
    new ConfigService(),
    attention,
    {} as never,
  );
}

test('the other branch uses the last attention branch and starts a fresh summary', async () => {
  const result = await assistant([district1, district7]).ask(
    principal,
    followup,
    district1.id,
    context,
  );

  assert.equal(result.text, district7.name);
  assert.deepEqual('attention' in result && result.attention, {
    asOf: context.asOf,
    locationId: district7.id,
    locationKind: 'branches',
  });
});

test('requests for retired quotation and CRM catalog data do not use another data source', async () => {
  const demo = assistant([district1]);

  for (const question of [
    'Có bao nhiêu nhóm khách hàng?',
    'Báo giá sắp hết hạn',
    'Chức vụ liên hệ',
  ]) {
    const result = await demo.ask(principal, question);

    assert.equal(result.status, 'insufficient');
    assert.deepEqual(result.sources, []);
  }
});

test('the other branch asks for clarification when several permitted alternatives exist', async () => {
  const result = await assistant([district1, district3, district7]).ask(
    principal,
    followup,
    undefined,
    context,
  );

  assert.equal(result.status, 'insufficient');
  assert.match(result.text, /Chi nhánh Quận 3, Chi nhánh Quận 7/);
});

test('the other branch requires a prior branch and stays within the permitted branch scope', async () => {
  assert.match((await assistant([district1, district7]).ask(principal, followup)).text, /cụ thể/);
  assert.match(
    (await assistant([district1]).ask(principal, followup, undefined, context)).text,
    /chưa có chi nhánh khác/,
  );
  assert.match(
    (await assistant([district7]).ask(principal, followup, undefined, context)).text,
    /không còn trong phạm vi/,
  );
});

test('comparison uses the two most recent branch IDs in conversation order', async () => {
  const result = await assistant([district3, district7, district1]).ask(
    principal,
    comparison,
    district3.id,
    context,
    [district1.id, district7.id],
  );

  assert.equal(result.text, 'Chi nhánh Quận 1 và Chi nhánh Quận 7');
});

test('comparison requires distinct and permitted branches', async () => {
  const demo = assistant([district1, district7]);

  for (const branchIds of [[], [district1.id], [district1.id, district1.id]]) {
    const result = await demo.ask(principal, comparison, undefined, context, branchIds);

    assert.equal(result.status, 'insufficient');
    assert.match(result.text, /hai chi nhánh khác nhau/);
  }

  const result = await demo.ask(principal, comparison, undefined, context, [
    district1.id,
    district3.id,
  ]);

  assert.equal(result.status, 'insufficient');
  assert.match(result.text, /phạm vi được phép xem/);
});

test('delivery follow-up keeps the comparison branch and time across pages', async () => {
  const demo = assistant([district1, district7]);
  const asOf = new Date(0).toISOString();
  const result = await demo.ask(principal, listLeader, district7.id, undefined, undefined, {
    asOf,
    deliveryLeadBranchId: district1.id,
  });
  const cursor = 'attention' in result ? result.attention : undefined;

  assert.equal(result.text, district1.name);
  assert.deepEqual(cursor, {
    asOf,
    locationId: district1.id,
    locationKind: 'branches',
    kind: 'deliveries',
    page: 1,
  });

  const next = await demo.ask(principal, 'xem tiếp', district7.id, cursor);

  assert.equal(next.text, district1.name);
  assert.deepEqual('attention' in next && next.attention, { ...cursor, page: 2 });
});

test('delivery follow-up requires an untied comparison and a permitted branch', async () => {
  const demo = assistant([district1, district7]);
  const asOf = new Date(0).toISOString();

  assert.match((await demo.ask(principal, listLeader)).text, /Hãy so sánh/);

  const tied = await demo.ask(principal, listLeader, undefined, undefined, undefined, {
    asOf,
    deliveryLeadBranchId: null,
  });

  assert.equal(tied.status, 'insufficient');
  assert.match(tied.text, /cùng số vận đơn chậm/);

  const unavailable = await demo.ask(principal, listLeader, undefined, undefined, undefined, {
    asOf,
  });

  assert.match(unavailable.text, /chưa đủ dữ liệu về vận đơn chậm/);

  const forbidden = await demo.ask(principal, listLeader, undefined, undefined, undefined, {
    asOf,
    deliveryLeadBranchId: district3.id,
  });

  assert.equal(forbidden.status, 'insufficient');
  assert.match(forbidden.text, /phạm vi được phép xem/);
});

test('comparison records the branch with more delayed deliveries and handles a tie', async () => {
  const now = new Date(0);
  const totals = new Map([
    [district1.id, 2],
    [district7.id, 3],
  ]);

  type ScopedOrder = { AND: [unknown, { branchId: string }] };
  type ScheduledOrder = { orders: { AND: [ScopedOrder, unknown] } };
  const core = {
    scope: () => ({}),
    prisma: {
      $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
      delivery: {
        count: async ({
          where,
        }: {
          where: {
            AND: [unknown, { OR: [ScheduledOrder] }];
          };
        }) => {
          const { branchId } = where.AND[1].OR[0].orders.AND[0].AND[1];
          const total = totals.get(branchId);

          assert.notEqual(total, undefined);

          return total;
        },
        findMany: async () => [],
      },
    },
  } as unknown as RetailCore;
  const attention = new ManagementAttention(core);
  const reader = { ...principal, permissions: ['deliveries.read'] };
  const first = { ...district1, kind: 'branches' } as const;
  const second = { ...district7, kind: 'branches' } as const;

  const result = await attention.compare(reader, first, second, now);

  assert.deepEqual(result?.attentionComparison, {
    asOf: now.toISOString(),
    branchIds: [district1.id, district7.id],
    deliveryLeadBranchId: district7.id,
  });

  totals.set(district1.id, 3);
  const tied = await attention.compare(reader, first, second, now);

  assert.deepEqual(tied?.attentionComparison, {
    asOf: now.toISOString(),
    branchIds: [district1.id, district7.id],
    deliveryLeadBranchId: null,
  });
});

test('tied stock totals let the user choose a compared branch', async () => {
  const demo = assistant([district1, district3, district7]);
  const asOf = new Date(0).toISOString();
  const compared = {
    asOf,
    branchIds: [district1.id, district7.id],
    stockLeadBranchId: null,
  };
  const tied = await demo.ask(
    principal,
    'Liệt kê hàng dưới ngưỡng của chi nhánh có nhiều hơn',
    undefined,
    undefined,
    undefined,
    compared,
  );
  const selection = 'attentionComparison' in tied ? tied.attentionComparison : undefined;
  const expectedSelection = { ...compared, selectionKind: 'stock' as const };

  assert.match(tied.text, /Chi nhánh Quận 1 hay Chi nhánh Quận 7/);
  assert.deepEqual(selection, expectedSelection);

  const selected = await demo.ask(
    principal,
    'Quận 7 nhé',
    undefined,
    undefined,
    undefined,
    expectedSelection,
  );
  const cursor = 'attention' in selected ? selected.attention : undefined;

  assert.equal(selected.text, district7.name);
  assert.deepEqual(cursor, {
    asOf,
    locationId: district7.id,
    locationKind: 'branches',
    kind: 'stock',
    page: 1,
  });

  const next = await demo.ask(principal, 'xem tiếp', undefined, cursor, undefined, compared);

  assert.deepEqual('attention' in next && next.attention, { ...cursor, page: 2 });
});
