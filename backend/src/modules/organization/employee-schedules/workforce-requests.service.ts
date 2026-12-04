import { Injectable } from '@nestjs/common';
import type { Prisma, StaffWorkRequest } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type {
  AssignReplacementDto,
  CreateWorkRequestDto,
  RegisterAvailabilityDto,
  ReviewWorkRequestDto,
  TargetDto,
} from './workforce.dto.js';
import {
  locationFields,
  managerLocation,
  requireEmployee,
  staffLocation,
  type WorkLocation,
} from './workforce-scope.js';
import {
  availabilityTimes,
  dayKey,
  intersection,
  interval,
  localDay,
  localTimestamp,
  minuteMs,
  minutes,
  overlap,
  plusDays,
  subtract,
  weekRange,
  sameDayWindowTimes,
  type Interval,
} from './workforce-time.js';

type SiteScope = ReturnType<typeof locationFields> & { businessId: string };

@Injectable()
export class WorkforceRequestsService {
  constructor(private readonly core: RetailCore) {}

  registerAvailability(principal: AuthPrincipal, { week, windows }: RegisterAvailabilityDto) {
    const range = weekRange(week);
    const today = localDay();
    const scope = { businessId: principal.businessId, ...locationFields(staffLocation(principal)) };
    const account = { ...scope, userId: principal.userId, kind: 'AVAILABILITY' };
    const days = new Set(windows.map(({ workDate }) => workDate));

    if (days.size !== windows.length) {
      invalid('Chỉ đăng ký một khung giờ cho mỗi ngày trong lần gửi này.');
    }

    const slots = windows.map(({ workDate, startTime, endTime }) => {
      if (workDate < week || workDate >= dayKey(range.lt) || workDate < today) {
        invalid('Chọn ngày từ hôm nay trở đi trong tuần đang đăng ký.');
      }

      return { workDate: new Date(workDate), ...availabilityTimes(workDate, startTime, endTime) };
    });

    return this.core.run(
      principal,
      async (tx) => {
        await this.assertAvailabilityOpen(tx, scope, range.gte);

        const existing = await tx.staffWorkRequest.findMany({
          where: {
            ...account,
            status: { in: ['PENDING', 'APPROVED'] },
            startsAt: { lt: localTimestamp(plusDays(week, 8), '00:00') },
            endsAt: { gt: localTimestamp(week, '00:00') },
          },
        });
        const added = [];

        for (const slot of slots) {
          const time = interval(slot);
          const exact = existing.some(
            (item) => item.startsAt.getTime() === time.start && item.endsAt.getTime() === time.end,
          );

          if (exact) {
            continue;
          }

          if ([...existing, ...added].some((item) => overlap(time, interval(item)))) {
            throw conflict(
              'WORK_REQUEST_EXISTS',
              'Khung giờ ngày ' + dayKey(slot.workDate) + ' bị trùng.',
            );
          }

          added.push(slot);
        }

        if (added.length) {
          await tx.staffWorkRequest.createMany({
            data: added.map((slot) => ({ ...account, ...slot })),
          });
        }

        return { registered: added.length };
      },
      false,
    );
  }

  private async assertAvailabilityOpen(tx: Prisma.TransactionClient, scope: SiteScope, week: Date) {
    const published = await tx.staffWeeklyPlan.findFirst({
      where: { ...scope, week, publishedAt: { not: null } },
      select: { id: true },
    });

    if (published) {
      invalid('Tuần này đã công bố lịch. Vui lòng gửi đơn đổi ca hoặc xin nghỉ.');
    }
  }

  create(principal: AuthPrincipal, body: CreateWorkRequestDto) {
    const location = staffLocation(principal);
    const scope = { businessId: principal.businessId, ...locationFields(location) };
    const userId = principal.userId;
    const reason = body.reason?.trim() || null;

    return this.core.run(
      principal,
      async (tx) => {
        const data: Prisma.StaffWorkRequestUncheckedCreateInput = {
          ...scope,
          userId,
          kind: body.kind,
          reason,
          workDate: new Date(body.workDate),
          startsAt: localTimestamp(body.workDate, '00:00'),
          endsAt: localTimestamp(plusDays(body.workDate, 1), '00:00'),
        };

        if (body.kind === 'LATE') {
          if (!reason) {
            invalid('Nhập lý do check-in muộn.');
          }

          const delayed = await this.lateWindow(tx, scope, userId, data.workDate as Date);

          Object.assign(data, delayed);
        } else if (body.kind === 'SWAP') {
          const shift = await this.findShift(tx, scope, body.scheduleId);
          const other = await this.findShift(tx, scope, body.otherScheduleId);

          if (
            shift.userId !== userId ||
            other.userId === userId ||
            shift.startsAt <= new Date() ||
            other.startsAt <= new Date()
          ) {
            invalid('Chọn ca sắp tới của bạn và ca sắp tới của đồng nghiệp cùng địa điểm.');
          }

          const weekDay = shift.workDate.getUTCDay();
          const week = plusDays(dayKey(shift.workDate), -((weekDay + 6) % 7));

          if (other.workDate < new Date(week) || other.workDate >= new Date(plusDays(week, 7))) {
            invalid('Hai ca đổi phải nằm trong cùng một tuần.');
          }

          Object.assign(data, {
            workDate: shift.workDate,
            startsAt: shift.startsAt,
            endsAt: shift.endsAt,
            scheduleId: shift.id,
            otherScheduleId: other.id,
            otherUserId: other.userId,
          });
        } else {
          const hasTime = Boolean(body.startTime || body.endTime);

          if (body.kind === 'AVAILABILITY' && (!hasTime || body.workDate < localDay())) {
            invalid('Nhập khung giờ có thể làm từ hôm nay trở đi.');
          }

          if (hasTime) {
            if (!body.startTime || !body.endTime) {
              invalid('Nhập cả giờ bắt đầu và giờ kết thúc.');
            }

            const toWindow = body.kind === 'AVAILABILITY' ? availabilityTimes : sameDayWindowTimes;

            Object.assign(data, toWindow(body.workDate, body.startTime, body.endTime));
          }

          if (body.kind === 'AVAILABILITY') {
            const monday = plusDays(
              body.workDate,
              -((new Date(body.workDate).getUTCDay() + 6) % 7),
            );

            await this.assertAvailabilityOpen(tx, scope, new Date(monday));
          }
        }

        const duplicate = await tx.staffWorkRequest.findFirst({
          where: {
            ...scope,
            userId,
            kind: body.kind,
            status: { in: ['APPROVED', 'PENDING'] },
            ...(body.kind === 'SWAP'
              ? { OR: [{ scheduleId: data.scheduleId }, { otherScheduleId: data.otherScheduleId }] }
              : { startsAt: { lt: data.endsAt }, endsAt: { gt: data.startsAt } }),
          },
          select: { id: true },
        });

        if (duplicate) {
          throw conflict('WORK_REQUEST_EXISTS', 'Đã có đơn cùng loại cho ca hoặc khung giờ này.');
        }

        return tx.staffWorkRequest.create({ data });
      },
      false,
    );
  }

  withdraw(principal: AuthPrincipal, id: string) {
    const scope = { businessId: principal.businessId, ...locationFields(staffLocation(principal)) };

    return this.core.run(
      principal,
      async (tx) => {
        const request = await this.findRequest(tx, scope, id);

        if (request.userId !== principal.userId) {
          throw notFound('WORK_REQUEST_NOT_FOUND', 'Không tìm thấy đơn của bạn.');
        }

        if (request.status !== 'PENDING') {
          throw conflict('WORK_REQUEST_REVIEWED', 'Chỉ rút được đơn đang chờ xử lý.');
        }

        if (request.kind === 'AVAILABILITY') {
          const date = dayKey(request.workDate);
          const week = plusDays(date, -((request.workDate.getUTCDay() + 6) % 7));

          await this.assertAvailabilityOpen(tx, scope, new Date(week));
        }

        return tx.staffWorkRequest.update({ where: { id }, data: { status: 'WITHDRAWN' } });
      },
      false,
    );
  }

  review(principal: AuthPrincipal, id: string, body: ReviewWorkRequestDto) {
    const location = managerLocation(principal, body, true);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.core.run(principal, async (tx) => {
      const request = await this.findRequest(tx, scope, id);

      if (request.status !== 'PENDING' || request.kind === 'AVAILABILITY') {
        throw conflict('WORK_REQUEST_REVIEWED', 'Đơn này không còn chờ duyệt.');
      }

      if (request.userId === principal.userId || request.otherUserId === principal.userId) {
        invalid('Quản lý không thể tự duyệt đơn có liên quan đến mình.');
      }

      if (body.replacementUserId && (request.kind !== 'LEAVE' || body.status !== 'APPROVED')) {
        invalid('Chỉ phân người thay khi duyệt đơn nghỉ.');
      }

      if (body.status === 'APPROVED' && request.kind === 'SWAP') {
        await this.swap(tx, scope, location, request);
      }

      if (body.status === 'APPROVED' && request.kind === 'LATE') {
        const current = await this.lateWindow(tx, scope, request.userId, request.workDate);

        if (
          current.startsAt.getTime() !== request.startsAt.getTime() ||
          current.endsAt.getTime() !== request.endsAt.getTime()
        ) {
          invalid('Giờ phải vào ca đã thay đổi. Từ chối đơn này để nhân viên gửi lại nếu cần.');
        }
      }

      if (body.replacementUserId) {
        await this.replace(tx, scope, location, request, body.replacementUserId);
      }

      return tx.staffWorkRequest.update({
        where: { id },
        data: {
          status: body.status,
          reviewNote: body.note?.trim() || null,
          reviewedAt: new Date(),
          reviewedById: principal.userId,
          replacementUserId: body.replacementUserId,
        },
      });
    });
  }

  assignReplacement(principal: AuthPrincipal, id: string, body: AssignReplacementDto) {
    const location = managerLocation(principal, body, true);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.core.run(principal, async (tx) => {
      const request = await this.findRequest(tx, scope, id);

      if (request.kind !== 'LEAVE' || request.status !== 'APPROVED' || request.replacementUserId) {
        invalid('Chỉ bổ sung người thay cho đơn nghỉ đã duyệt và chưa có người thay.');
      }

      await this.replace(tx, scope, location, request, body.replacementUserId);

      return tx.staffWorkRequest.update({
        where: { id },
        data: { replacementUserId: body.replacementUserId },
      });
    });
  }

  private async lateWindow(
    tx: Prisma.TransactionClient,
    scope: SiteScope,
    userId: string,
    day: Date,
  ) {
    const shifts = await tx.employeeSchedule.findMany({
      where: { ...scope, userId, workDate: day, status: { not: 'CANCELLED' } },
      orderBy: { startsAt: 'asc' },
    });
    const punch = await tx.staffAttendance.findFirst({
      where: {
        businessId: scope.businessId,
        userId,
        workDate: day,
        OR: [scope, { branchId: null, warehouseId: null }],
      },
    });

    const firstShift = shifts[0];
    const lastShift = shifts.at(-1);

    if (!firstShift || !lastShift || !punch) {
      invalid('Ngày này cần có ca làm và giờ check-in để giải trình.');
    }

    const leave = await tx.staffWorkRequest.findMany({
      where: {
        ...scope,
        userId,
        kind: 'LEAVE',
        status: 'APPROVED',
        startsAt: { lt: lastShift.endsAt },
        endsAt: { gt: firstShift.startsAt },
      },
    });
    const first = subtract(shifts.map(interval), leave.map(interval))[0];
    const checkedIn = Math.floor(punch.checkedInAt.getTime() / minuteMs) * minuteMs;

    if (!first || checkedIn <= Math.floor(first.start / minuteMs) * minuteMs) {
      invalid('Ngày này không có lượt check-in muộn so với ca phải làm.');
    }

    return { startsAt: new Date(first.start), endsAt: new Date(checkedIn) };
  }

  private async findShift(tx: Prisma.TransactionClient, scope: SiteScope, id?: string | null) {
    const row = id
      ? await tx.employeeSchedule.findFirst({
          where: { ...scope, id, status: { not: 'CANCELLED' } },
        })
      : null;

    if (!row) {
      throw notFound('WORK_SHIFT_NOT_FOUND', 'Không tìm thấy ca làm tại địa điểm này.');
    }

    return row;
  }

  private async findRequest(tx: Prisma.TransactionClient, scope: SiteScope, id: string) {
    const row = await tx.staffWorkRequest.findFirst({ where: { ...scope, id } });

    if (!row) {
      throw notFound('WORK_REQUEST_NOT_FOUND', 'Không tìm thấy đơn tại địa điểm này.');
    }

    return row;
  }

  private async checkFree(
    tx: Prisma.TransactionClient,
    scope: SiteScope,
    userId: string,
    time: Interval,
    skip: string[] = [],
  ) {
    const range = { startsAt: { lt: new Date(time.end) }, endsAt: { gt: new Date(time.start) } };
    const busy = await tx.employeeSchedule.findFirst({
      where: {
        businessId: scope.businessId,
        userId,
        ...range,
        status: { not: 'CANCELLED' },
        id: { notIn: skip },
      },
      select: { id: true },
    });
    const leave = await tx.staffWorkRequest.findFirst({
      where: { ...scope, userId, ...range, kind: 'LEAVE', status: 'APPROVED' },
      select: { id: true },
    });

    if (busy || leave) {
      invalid('Nhân viên được chọn có ca trùng giờ hoặc đã được duyệt nghỉ.');
    }
  }

  private async swap(
    tx: Prisma.TransactionClient,
    scope: SiteScope,
    location: WorkLocation,
    request: StaffWorkRequest,
  ) {
    const first = await this.findShift(tx, scope, request.scheduleId);
    const second = await this.findShift(tx, scope, request.otherScheduleId);

    if (
      first.userId !== request.userId ||
      second.userId !== request.otherUserId ||
      first.startsAt <= new Date() ||
      second.startsAt <= new Date() ||
      first.startsAt.getTime() !== request.startsAt.getTime() ||
      first.endsAt.getTime() !== request.endsAt.getTime()
    ) {
      invalid('Ca đã bắt đầu hoặc đã thay đổi. Hãy kiểm tra và tạo đơn mới.');
    }

    const skip = [first.id, second.id];

    for (const [employee, incoming] of [
      [first, second],
      [second, first],
    ] as const) {
      await requireEmployee(tx, scope.businessId, location, employee.userId);
      await this.checkFree(tx, scope, employee.userId, interval(incoming), skip);
      const occupied = await tx.staffWorkRequest.findFirst({
        where: {
          ...scope,
          userId: employee.userId,
          kind: 'LEAVE',
          status: 'APPROVED',
          startsAt: { lt: employee.endsAt },
          endsAt: { gt: employee.startsAt },
        },
        select: { id: true },
      });

      if (occupied) {
        invalid('Ca đang có phần nghỉ đã duyệt. Vui lòng xử lý ca đó trước khi đổi.');
      }

      const monday = plusDays(
        dayKey(employee.workDate),
        -((employee.workDate.getUTCDay() + 6) % 7),
      );
      const workDate = { gte: new Date(monday), lt: new Date(plusDays(monday, 7)) };
      const plan = await tx.staffWeeklyPlan.findFirst({
        where: { ...scope, week: workDate.gte, publishedAt: { not: null } },
        select: { targets: true },
      });
      const target = (plan?.targets as unknown as TargetDto[] | undefined)?.find(
        ({ userId }) => userId === employee.userId,
      );

      if (target) {
        const others = await tx.employeeSchedule.findMany({
          where: {
            ...scope,
            userId: employee.userId,
            workDate,
            status: { not: 'CANCELLED' },
            id: { notIn: skip },
          },
        });
        const approved = await tx.staffWorkRequest.findMany({
          where: {
            ...scope,
            userId: employee.userId,
            kind: 'LEAVE',
            status: 'APPROVED',
            startsAt: { lt: localTimestamp(plusDays(monday, 8), '00:00') },
            endsAt: { gt: localTimestamp(monday, '00:00') },
          },
        });

        if (
          minutes(subtract([...others, incoming].map(interval), approved.map(interval))) <
          target.minutes
        ) {
          invalid('Đổi ca sẽ làm nhân viên thiếu định mức giờ của tuần.');
        }
      }
    }

    const updatedAt = new Date();

    await tx.employeeSchedule.update({
      where: { id: first.id },
      data: { userId: second.userId, updatedAt },
    });
    await tx.employeeSchedule.update({
      where: { id: second.id },
      data: { userId: first.userId, updatedAt },
    });
  }

  private async replace(
    tx: Prisma.TransactionClient,
    scope: SiteScope,
    location: WorkLocation,
    request: StaffWorkRequest,
    userId: string,
  ) {
    if (request.userId === userId) {
      invalid('Chọn một nhân viên khác để thay ca.');
    }

    await requireEmployee(tx, scope.businessId, location, userId);
    const original = await tx.employeeSchedule.findMany({
      where: {
        ...scope,
        userId: request.userId,
        status: { not: 'CANCELLED' },
        startsAt: { lt: request.endsAt },
        endsAt: { gt: request.startsAt },
      },
    });
    const from = Math.ceil(Date.now() / minuteMs) * minuteMs;
    const remaining = { ...interval(request), start: Math.max(from, request.startsAt.getTime()) };
    const slots = original.flatMap((shift) =>
      intersection(remaining, interval(shift)).map((time) => ({ shift, time })),
    );

    if (!slots.length) {
      invalid('Đơn nghỉ không còn phần ca sắp tới cần người thay.');
    }

    for (const { time } of slots) {
      await this.checkFree(tx, scope, userId, time);
    }

    for (const { shift, time } of slots) {
      await tx.employeeSchedule.create({
        data: {
          ...scope,
          userId,
          workDate: new Date(localDay(new Date(time.start))),
          startsAt: new Date(time.start),
          endsAt: new Date(time.end),
          weeklyPlanId: shift.weeklyPlanId,
          note: 'Thay ca nghỉ đã duyệt',
        },
      });
    }
  }
}
