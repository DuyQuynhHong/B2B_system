import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '../../../../generated/prisma/client.js';
import { classify, normalize } from './management-assistant.knowledge.js';
import { managementDigestDay } from './management-digest.service.js';
import { ManagementInsights, priorPeriod } from './management-insights.service.js';

const principal = {
  businessId: 'demo',
  userId: 'manager',
  sessionId: '',
  branchId: null,
  permissions: ['stock-transfers.write'],
};
const decimal = (value: number) => new Prisma.Decimal(value);

test('routes natural questions to the new read-only capabilities', () => {
  assert.equal(classify(normalize('Tại sao tuần này Quận 7 lãi giảm?')), 'profitChanges');
  assert.equal(
    classify(normalize('Mặt hàng nào có nguy cơ hết trong 7 ngày tới?')),
    'restockForecast',
  );
  assert.equal(
    classify(normalize('Cuối tuần này chi nhánh nào thiếu người, tối thiểu 3 người mỗi ca?')),
    'shiftCoverage',
  );
});

test('nightly report uses the Vietnam calendar day starting at 22:00', () => {
  assert.equal(managementDigestDay(new Date('2026-12-06T14:59:59Z')), undefined);
  assert.equal(
    managementDigestDay(new Date('2026-12-06T15:00:00Z'))?.toISOString(),
    '2026-12-06T00:00:00.000Z',
  );
  assert.equal(managementDigestDay(new Date('2026-12-06T17:00:00Z')), undefined);
});

test('financial comparison uses an equal preceding period and exact report totals', async () => {
  const period = { from: '2026-12-01', to: '2026-12-03' };

  assert.deepEqual(priorPeriod(period), { from: '2026-11-28', to: '2026-11-30' });
  const insights = new ManagementInsights(
    {} as never,
    {
      getSalesReport: async (_principal: unknown, query: { from: string; branchId: string }) => {
        assert.equal(query.branchId, 'branch');
        const latest = query.from === period.from;

        return {
          completedOrders: latest ? 4 : 5,
          returnedOrders: latest ? 1 : 0,
          netRevenue: decimal(latest ? 350_000 : 500_000),
          grossRevenue: decimal(latest ? 400_000 : 500_000),
          grossProfit: decimal(latest ? 130_000 : 300_000),
          creditedRevenue: decimal(latest ? 50_000 : 0),
          salesCost: decimal(latest ? 230_000 : 200_000),
          recoveredCost: decimal(latest ? 10_000 : 0),
          orders: [
            { discountAmount: decimal(latest ? 30_000 : 0), promotionDiscountAmount: decimal(0) },
          ],
        };
      },
    } as never,
  );
  const answer = await insights.explainProfit(principal, period, {
    id: 'branch',
    name: 'Quận 7',
    kind: 'branches',
  });

  assert.match(answer?.text ?? '', /300\.000 ₫ → 130\.000 ₫/);
  assert.match(answer?.text ?? '', /Giảm giá và khuyến mãi: -30\.000/);
  assert.match(answer?.text ?? '', /Giá vốn sau thu hồi hàng: -20\.000/);
});

test('warehouse recommendations do not reuse the same donor stock across destinations', async () => {
  const stock = (warehouse: string) => ({
    code: 'SKU',
    product: 'Sản phẩm',
    warehouse,
    available: decimal(0),
    demand: decimal(8),
    shortage: decimal(8),
    donor: 'Kho dư',
    donorId: 'donor',
    surplus: decimal(10),
  });
  const insights = new ManagementInsights(
    {
      scope: () => ({}),
      prisma: {
        warehouse: { findMany: async () => [{ id: 'warehouse', branchId: null }] },
        $queryRaw: async () => [stock('Kho A'), stock('Kho B')],
      },
    } as never,
    {} as never,
  );
  const answer = await insights.restock(principal, 7);

  assert.match(answer?.text ?? '', /Kho A.+chuyển 8 từ Kho dư/);
  assert.match(answer?.text ?? '', /Kho B.+chuyển 2 từ Kho dư; Gợi ý nhập 6/);
});

test('coverage deduplicates staff, finds zero-person shifts, and identifies unconfigured branches', async () => {
  const fullShift = {
    branchId: 'branch',
    workDate: new Date('2026-12-12'),
    startsAt: new Date('2026-12-12T01:00:00Z'),
    endsAt: new Date('2026-12-12T05:00:00Z'),
    userId: 'staff',
  };
  const insights = new ManagementInsights(
    {
      scope: () => ({}),
      prisma: {
        branch: {
          findMany: async () => [
            { id: 'branch', name: 'Quận 7' },
            { id: 'unconfigured', name: 'Quận 1' },
          ],
        },
        shiftTemplate: {
          findMany: async () => [
            { branchId: 'branch', name: 'Ca sáng', startTime: '08:00', endTime: '12:00' },
          ],
        },
        employeeSchedule: { findMany: async () => [fullShift, fullShift] },
      },
    } as never,
    {} as never,
  );
  const answer = await insights.staffing(principal, { from: '2026-12-12', to: '2026-12-13' }, 2);

  assert.match(answer?.text ?? '', /2026-12-12.+1\/2, thiếu 1/);
  assert.match(answer?.text ?? '', /2026-12-13.+0\/2, thiếu 2/);
  assert.match(answer?.text ?? '', /Chưa có mẫu ca cấp chi nhánh để đối chiếu: Quận 1/);
});
