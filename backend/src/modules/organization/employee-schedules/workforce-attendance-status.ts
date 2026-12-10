import type {
  EmployeeSchedule,
  Prisma,
  StaffAttendance,
} from '../../../../generated/prisma/client.js';
import { ScheduleStatus } from '../../../../generated/prisma/enums.js';
import { shiftAttendance } from './workforce-time.js';

export const reconcilableScheduleStatuses: ScheduleStatus[] = [
  ScheduleStatus.SCHEDULED,
  ScheduleStatus.NOT_WORKED,
];

type AttendanceSchedule = Pick<EmployeeSchedule, 'id' | 'status' | 'startsAt' | 'endsAt'>;

export async function saveCheckoutStatuses(
  tx: Prisma.TransactionClient,
  shifts: AttendanceSchedule[],
  attendance: Pick<StaffAttendance, 'checkedInAt' | 'checkedOutAt'>,
  now: Date,
) {
  const changes = new Map<ScheduleStatus, string[]>();

  for (const shift of shifts) {
    const { status } = shiftAttendance(shift, attendance, now.getTime());

    if (status !== ScheduleStatus.FULL_HOURS && status !== ScheduleStatus.INSUFFICIENT_HOURS) {
      continue;
    }

    const ids = changes.get(status) ?? [];

    ids.push(shift.id);
    changes.set(status, ids);
  }

  for (const [status, ids] of changes) {
    await tx.employeeSchedule.updateMany({
      where: { id: { in: ids }, status: { in: reconcilableScheduleStatuses } },
      data: { status, updatedAt: now },
    });
  }
}
