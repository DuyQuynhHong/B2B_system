import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { ScheduleStatus } from '../../../../generated/prisma/enums.js';
import { saveCheckoutStatuses } from './workforce-attendance-status.js';

test('persists attendance results and replaces an absence when a valid checkout arrives', async () => {
  const startsAt = new Date('2026-12-08T08:00:00+07:00');
  const endsAt = new Date('2026-12-08T17:00:00+07:00');
  const lateCheckIn = new Date('2026-12-08T08:15:00+07:00');
  const now = new Date('2026-12-08T23:00:00+07:00');
  const scheduled = { startsAt, endsAt, status: ScheduleStatus.SCHEDULED };
  const onTime = { ...scheduled, startsAt: lateCheckIn };
  const attendance = { checkedInAt: lateCheckIn, checkedOutAt: endsAt };
  const changes = new Map<ScheduleStatus, string[]>();
  const tx = {
    employeeSchedule: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: { in: string[] }; status: { in: ScheduleStatus[] } };
        data: { status: ScheduleStatus; updatedAt: Date };
      }) => {
        assert.deepEqual(where.status.in, [ScheduleStatus.SCHEDULED, ScheduleStatus.NOT_WORKED]);
        assert.equal(data.updatedAt, now);
        changes.set(data.status, where.id.in);
      },
    },
  } as unknown as Prisma.TransactionClient;

  await saveCheckoutStatuses(
    tx,
    [
      { ...onTime, id: 'complete' },
      { ...scheduled, id: 'incomplete' },
      { ...onTime, id: 'late-checkout', status: ScheduleStatus.NOT_WORKED },
      { ...onTime, id: 'cancelled', status: ScheduleStatus.CANCELLED },
      { ...scheduled, id: 'outside-punch', startsAt: endsAt, endsAt: now },
    ],
    attendance,
    now,
  );

  assert.deepEqual(
    changes,
    new Map([
      [ScheduleStatus.FULL_HOURS, ['complete', 'late-checkout']],
      [ScheduleStatus.INSUFFICIENT_HOURS, ['incomplete']],
    ]),
  );
});
