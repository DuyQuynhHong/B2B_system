import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type { StaffAttendanceRangeDto } from './staff-workspace.dto.js';
import {
  reconcilableScheduleStatuses,
  saveCheckoutStatuses,
} from './workforce-attendance-status.js';
import { locationFields } from './workforce-scope.js';
import { attendanceDayLockKey } from './workforce-time.js';

const dayMs = 24 * 60 * 60 * 1000;

function workDay(now: Date) {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

@Injectable()
export class StaffWorkspaceService {
  constructor(private readonly core: RetailCore) {}

  private async currentAttendance(
    principal: AuthPrincipal,
    now: Date,
    transaction: Prisma.TransactionClient,
  ) {
    const today = workDay(now);
    const workDate = new Date(today);
    const previousDay = new Date(workDate.getTime() - dayMs);
    const account = { businessId: principal.businessId, userId: principal.userId };
    const attendance = await transaction.staffAttendance.findFirst({
      where: {
        ...account,
        workDate: { in: [workDate, previousDay] },
      },
      orderBy: { workDate: 'desc' },
    });

    if (!attendance || attendance.workDate.getTime() === workDate.getTime()) {
      return attendance;
    }

    const endsAfter = attendance.checkedOutAt ? now : new Date(`${today}T00:00:00+07:00`);
    const overnightShift = await this.overnightShift(
      principal,
      previousDay,
      endsAfter,
      transaction,
    );

    return overnightShift ? attendance : null;
  }

  private overnightShift(
    principal: AuthPrincipal,
    previousDay: Date,
    endsAfter: Date,
    transaction: Prisma.TransactionClient,
  ) {
    const location = assignedLocation(principal);

    return transaction.employeeSchedule.findFirst({
      where: {
        businessId: principal.businessId,
        userId: principal.userId,
        ...(location ? locationFields(location) : {}),
        workDate: previousDay,
        status: { not: 'CANCELLED' },
        startsAt: { lte: endsAfter },
        endsAt: { gt: endsAfter },
      },
      select: { workDate: true },
    });
  }

  listAttendance(principal: AuthPrincipal, { from, to }: StaffAttendanceRangeDto) {
    const range = { gte: new Date(from), lte: new Date(to) };
    const duration = range.lte.getTime() - range.gte.getTime();

    if (duration < 0 || duration >= 62 * dayMs) {
      invalid('Chọn khoảng chấm công hợp lệ, tối đa 62 ngày.');
    }

    return this.core.run(
      principal,
      async (transaction) => {
        const businessId = principal.businessId;
        const records = await transaction.staffAttendance.findMany({
          where: { businessId, userId: principal.userId, workDate: range },
          orderBy: { workDate: 'asc' },
          select: { id: true, workDate: true, checkedInAt: true, checkedOutAt: true },
        });
        const holidays = await transaction.holiday.findMany({
          where: { businessId, isActive: true, holidayDate: range },
          orderBy: [{ holidayDate: 'asc' }, { name: 'asc' }],
          select: { id: true, holidayDate: true, name: true },
        });

        return { records, holidays };
      },
      false,
      principal.businessId,
      false,
    );
  }

  getAttendance(principal: AuthPrincipal) {
    return this.core.run(
      principal,
      (transaction) => this.currentAttendance(principal, new Date(), transaction),
      false,
      principal.businessId,
      false,
    );
  }

  checkIn(principal: AuthPrincipal) {
    return this.core.run(
      principal,
      async (transaction) => {
        const now = new Date();
        const existing = await this.currentAttendance(principal, now, transaction);

        if (existing) {
          return existing;
        }

        const location = assignedLocation(principal);
        const workDate = new Date(workDay(now));
        const previousDay = new Date(workDate.getTime() - dayMs);
        const overnightShift = await this.overnightShift(principal, previousDay, now, transaction);

        return transaction.staffAttendance.create({
          data: {
            businessId: principal.businessId,
            userId: principal.userId,
            ...(location ? locationFields(location) : {}),
            workDate: overnightShift?.workDate ?? workDate,
            checkedInAt: now,
          },
        });
      },
      false,
    );
  }

  checkOut(principal: AuthPrincipal, id: string) {
    return this.core.run(
      principal,
      async (transaction) => {
        const attendance = await transaction.staffAttendance.findFirst({
          where: { id, businessId: principal.businessId, userId: principal.userId },
        });

        if (!attendance) {
          throw notFound('ATTENDANCE_NOT_FOUND', 'Không tìm thấy bản chấm công.');
        }

        if (attendance.checkedOutAt) {
          return attendance;
        }

        const now = new Date();
        const current = await this.currentAttendance(principal, now, transaction);

        if (current?.id !== id) {
          throw conflict(
            'ATTENDANCE_EXPIRED',
            'Đã qua ngày chấm công. Không thể ghi giờ ra cho lượt này.',
          );
        }

        const lockKey = attendanceDayLockKey(attendance.workDate);

        await transaction.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${lockKey}, 0))::text`;

        const updated = await transaction.staffAttendance.update({
          where: { id },
          data: { checkedOutAt: now },
        });

        if (attendance.checkedInAt < now) {
          const shifts = await transaction.employeeSchedule.findMany({
            where: {
              businessId: attendance.businessId,
              userId: attendance.userId,
              workDate: attendance.workDate,
              status: { in: reconcilableScheduleStatuses },
              startsAt: { lt: now },
              endsAt: { gt: attendance.checkedInAt },
              ...((attendance.branchId || attendance.warehouseId) && {
                branchId: attendance.branchId,
                warehouseId: attendance.warehouseId,
              }),
            },
            select: { id: true, status: true, startsAt: true, endsAt: true },
          });

          await saveCheckoutStatuses(transaction, shifts, updated, now);
        }

        return updated;
      },
      false,
    );
  }
}
