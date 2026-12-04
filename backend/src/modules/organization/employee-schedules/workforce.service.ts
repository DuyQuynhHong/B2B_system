import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden } from '../../../common/http-errors.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type {
  AssignmentDto,
  CoverageDto,
  LocationWeekDto,
  MonthlyReportDto,
  PublishPlanDto,
  SavePlanDto,
  TargetDto,
  WeekDto,
} from './workforce.dto.js';
import {
  canReadCompany,
  locationFields,
  managerLocation,
  personSelect,
  requireLocation,
  roster,
  staffLocation,
} from './workforce-scope.js';
import {
  dailyHours,
  dayKey,
  intersection,
  interval,
  localTimestamp,
  minutes,
  overlap,
  plusDays,
  sameDayWindowTimes,
  subtract,
  weekRange,
  windowTimes,
  type Interval,
} from './workforce-time.js';

const requestInclude = {
  user: { select: personSelect },
  reviewedBy: { select: personSelect },
} as const;
const scheduleSelect = {
  id: true,
  userId: true,
  workDate: true,
  startsAt: true,
  endsAt: true,
  weeklyPlanId: true,
  users: { select: personSelect },
} as const;

function groupBy<T>(rows: T[], keyFor: (row: T) => string) {
  const groups = new Map<string, T[]>();

  for (const row of rows) {
    const key = keyFor(row);
    const group = groups.get(key);

    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  return groups;
}

@Injectable()
export class WorkforceService {
  constructor(private readonly core: RetailCore) {}

  locations(principal: AuthPrincipal) {
    if (principal.managedLocation) {
      return Promise.resolve({ managed: true, locations: [principal.managedLocation] });
    }

    if (!canReadCompany(principal)) {
      throw forbidden('WORK_LOCATION_FORBIDDEN', 'Bạn không có quyền xem dữ liệu nhân sự.');
    }

    return this.read(principal, async (tx) => {
      const where = { businessId: principal.businessId };
      const select = { id: true, name: true } as const;
      const orderBy = { name: 'asc' } as const;
      const branches = await tx.branch.findMany({ where, select, orderBy });
      const warehouses = await tx.warehouse.findMany({
        where: { ...where, branchId: null },
        select,
        orderBy,
      });

      return {
        managed: false,
        locations: [
          ...branches.map((place) => ({ ...place, kind: 'branches' as const })),
          ...warehouses.map((place) => ({ ...place, kind: 'warehouses' as const })),
        ],
      };
    });
  }

  ownWeek(principal: AuthPrincipal, { week }: WeekDto) {
    const workDate = weekRange(week);
    const location = staffLocation(principal);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.read(principal, async (tx) => {
      const requests = await tx.staffWorkRequest.findMany({
        where: { ...scope, userId: principal.userId, workDate },
        orderBy: [{ workDate: 'asc' }, { createdAt: 'desc' }],
      });
      const shifts = await this.weekShifts(tx, scope, workDate);
      const published = await tx.staffWeeklyPlan.findFirst({
        where: { ...scope, week: workDate.gte, publishedAt: { not: null } },
        select: { id: true },
      });

      return {
        location,
        availabilityClosed: Boolean(published),
        requests,
        shifts: shifts.filter((shift) => shift.userId === principal.userId),
        swapOptions: shifts
          .filter((shift) => shift.userId !== principal.userId && shift.startsAt > new Date())
          .map(({ id, workDate, startsAt, endsAt, users }) => ({
            id,
            workDate,
            startsAt,
            endsAt,
            users,
          })),
      };
    });
  }

  week(principal: AuthPrincipal, query: LocationWeekDto) {
    const location = managerLocation(principal, query);
    const workDate = weekRange(query.week);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.read(principal, async (tx) => {
      await requireLocation(tx, scope.businessId, location);
      const employees = await roster(tx, scope.businessId, location);
      const plan = await tx.staffWeeklyPlan.findFirst({ where: { ...scope, week: workDate.gte } });
      const shifts = await this.weekShifts(tx, scope, workDate);
      const requests = await tx.staffWorkRequest.findMany({
        where: { ...scope, workDate },
        include: requestInclude,
        orderBy: [{ workDate: 'asc' }, { createdAt: 'desc' }],
      });
      const relatedIds = requests.flatMap(({ scheduleId, otherScheduleId }) =>
        [scheduleId, otherScheduleId].filter((id): id is string => Boolean(id)),
      );
      const swapShifts = await tx.employeeSchedule.findMany({
        where: { ...scope, id: { in: relatedIds } },
        select: scheduleSelect,
      });
      const leave = await tx.staffWorkRequest.findMany({
        where: {
          ...scope,
          kind: 'LEAVE',
          status: 'APPROVED',
          startsAt: { lt: localTimestamp(plusDays(dayKey(workDate.lt), 1), '00:00') },
          endsAt: { gt: localTimestamp(query.week, '00:00') },
        },
      });
      const effective = this.staffingIntervals(shifts, leave);
      const coverage = plan?.publishedAt ? (plan.coverage as unknown as CoverageDto[]) : [];
      const coverageGaps = coverage.filter(
        (rule) =>
          !this.meetsCoverage(
            interval(windowTimes(rule.workDate, rule.startTime, rule.endTime)),
            rule.minimum,
            effective,
          ),
      );

      return { employees, plan, shifts, requests, swapShifts, coverageGaps };
    });
  }

  savePlan(principal: AuthPrincipal, body: SavePlanDto) {
    const location = managerLocation(principal, body, true);
    const range = weekRange(body.week);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.core.run(principal, async (tx) => {
      const existing = await tx.staffWeeklyPlan.findFirst({ where: { ...scope, week: range.gte } });

      this.checkVersion(existing, body.version);
      const employees = await roster(tx, scope.businessId, location);
      const ids = new Set(employees.map(({ id }) => id));

      for (const { userId } of [...body.targets, ...body.assignments]) {
        if (!ids.has(userId)) {
          invalid('Chỉ phân ca cho nhân viên đang làm việc tại địa điểm này.');
        }
      }

      if (new Set(body.targets.map(({ userId }) => userId)).size !== body.targets.length) {
        invalid('Mỗi nhân viên chỉ có một định mức giờ trong tuần.');
      }

      for (const row of [...body.assignments, ...body.coverage]) {
        if (row.workDate < body.week || row.workDate >= dayKey(range.lt)) {
          invalid('Ngày làm việc phải nằm trong tuần đang phân ca.');
        }

        sameDayWindowTimes(row.workDate, row.startTime, row.endTime);
      }

      const data = {
        assignments: body.assignments.map(({ userId, workDate, startTime, endTime }) => ({
          userId,
          workDate,
          startTime,
          endTime,
        })),
        coverage: body.coverage.map(({ workDate, startTime, endTime, minimum }) => ({
          workDate,
          startTime,
          endTime,
          minimum,
        })),
        targets: body.targets.map(({ userId, minutes }) => ({ userId, minutes })),
      };

      return existing
        ? tx.staffWeeklyPlan.update({
            where: { id: existing.id },
            data: { ...data, version: { increment: 1 } },
          })
        : tx.staffWeeklyPlan.create({ data: { ...scope, week: range.gte, ...data } });
    });
  }

  publishPlan(principal: AuthPrincipal, body: PublishPlanDto) {
    const location = managerLocation(principal, body, true);
    const range = weekRange(body.week);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.core.run(principal, async (tx) => {
      const plan = await tx.staffWeeklyPlan.findFirst({ where: { ...scope, week: range.gte } });

      if (!plan) {
        invalid('Lưu lịch nháp trước khi công bố.');
      }

      if (plan.publishedAt) {
        return plan;
      }

      this.checkVersion(plan, body.version);
      const employees = await roster(tx, scope.businessId, location);
      const planned = (plan.assignments as unknown as AssignmentDto[]).map((row) => ({
        userId: row.userId,
        workDate: new Date(row.workDate),
        ...sameDayWindowTimes(row.workDate, row.startTime, row.endTime),
      }));
      const coverage = plan.coverage as unknown as CoverageDto[];
      const targets = new Map(
        (plan.targets as unknown as TargetDto[]).map(({ userId, minutes }) => [userId, minutes]),
      );
      const names = new Map(employees.map(({ id, fullName }) => [id, fullName]));
      const current = await this.weekShifts(tx, scope, range);
      const from = localTimestamp(plusDays(body.week, -1), '00:00');
      const to = localTimestamp(plusDays(body.week, 8), '00:00');
      const existingElsewhere = await tx.employeeSchedule.findMany({
        where: {
          businessId: scope.businessId,
          userId: { in: employees.map(({ id }) => id) },
          status: { not: 'CANCELLED' },
          startsAt: { lt: to },
          endsAt: { gt: from },
        },
        select: { userId: true, startsAt: true, endsAt: true },
      });
      const absence = await tx.staffWorkRequest.findMany({
        where: {
          ...scope,
          OR: [
            { kind: 'AVAILABILITY', status: 'PENDING', workDate: range },
            { kind: 'LEAVE', status: 'APPROVED', startsAt: { lt: to }, endsAt: { gt: from } },
          ],
        },
      });

      if (!coverage.length && (planned.length || current.length)) {
        invalid('Nhập số người tối thiểu cho các khung giờ cần bố trí.');
      }

      for (const [index, item] of planned.entries()) {
        if (!names.has(item.userId)) {
          invalid('Có nhân viên trong bản nháp đã chuyển địa điểm hoặc ngừng làm việc.');
        }

        const time = interval(item);
        const conflictRows = [...existingElsewhere, ...planned.slice(0, index)];
        const personRequests = absence.filter(({ userId }) => userId === item.userId);
        const available = personRequests
          .filter(({ kind }) => kind === 'AVAILABILITY')
          .map(interval);
        const leave = personRequests.filter(({ kind }) => kind === 'LEAVE').map(interval);
        const name = names.get(item.userId);

        if (
          conflictRows.some(
            (shift) => shift.userId === item.userId && overlap(time, interval(shift)),
          )
        ) {
          invalid(name + ' có ca trùng giờ ngày ' + dayKey(item.workDate) + '.');
        }

        if (available.length && subtract([time], available).length) {
          invalid(name + ' có ca ngoài khung giờ đã đăng ký ngày ' + dayKey(item.workDate) + '.');
        }

        if (leave.some((slot) => overlap(time, slot))) {
          invalid(name + ' đã được duyệt nghỉ trong ca ngày ' + dayKey(item.workDate) + '.');
        }
      }

      const effective = this.staffingIntervals(
        [...current, ...planned],
        absence.filter(({ kind }) => kind === 'LEAVE'),
      );

      for (const employee of employees) {
        const target = targets.get(employee.id);

        if (target === undefined) {
          invalid('Nhập định mức giờ cho ' + employee.fullName + '.');
        }

        const worked = minutes(
          effective.filter(({ userId }) => userId === employee.id).map(({ time }) => time),
        );

        if (worked < target) {
          invalid(
            employee.fullName + ' còn thiếu ' + (target - worked) + ' phút so với định mức tuần.',
          );
        }
      }

      for (const rule of coverage) {
        const required = interval(sameDayWindowTimes(rule.workDate, rule.startTime, rule.endTime));

        if (!this.meetsCoverage(required, rule.minimum, effective)) {
          invalid(
            'Thiếu người ngày ' +
              rule.workDate +
              ' trong khung ' +
              rule.startTime +
              '–' +
              rule.endTime +
              '.',
          );
        }
      }

      if (planned.length) {
        await tx.employeeSchedule.createMany({
          data: planned.map((row) => ({ ...scope, ...row, weeklyPlanId: plan.id })),
        });
      }

      return tx.staffWeeklyPlan.update({
        where: { id: plan.id },
        data: { publishedAt: new Date(), version: { increment: 1 } },
      });
    });
  }

  monthly(principal: AuthPrincipal, query: MonthlyReportDto) {
    const location = managerLocation(principal, query);
    const scope = { businessId: principal.businessId, ...locationFields(location) };
    const first = query.month + '-01';
    const nextMonth = new Date(first);

    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const workDate = { gte: new Date(first), lt: nextMonth };
    const now = Date.now();

    return this.read(principal, async (tx) => {
      await requireLocation(tx, scope.businessId, location);
      const currentEmployees = await roster(tx, scope.businessId, location);
      const schedules = await this.weekShifts(tx, scope, workDate);
      const attendance = await tx.staffAttendance.findMany({
        where: {
          businessId: scope.businessId,
          workDate,
          OR: [
            locationFields(location),
            {
              branchId: null,
              warehouseId: null,
              userId: {
                in: [
                  ...new Set([
                    ...schedules.map(({ userId }) => userId),
                    ...(canReadCompany(principal) ? currentEmployees.map(({ id }) => id) : []),
                  ]),
                ],
              },
            },
          ],
        },
        include: { user: { select: personSelect } },
      });
      const requests = await tx.staffWorkRequest.findMany({
        where: {
          ...scope,
          kind: { in: ['LEAVE', 'LATE'] },
          status: { not: 'WITHDRAWN' },
          startsAt: { lt: localTimestamp(plusDays(dayKey(nextMonth), 1), '00:00') },
          endsAt: { gt: localTimestamp(first, '00:00') },
        },
        include: requestInclude,
        orderBy: [{ workDate: 'asc' }, { createdAt: 'asc' }],
      });
      const employeeMap = new Map(
        [
          ...currentEmployees,
          ...schedules.map(({ users }) => users),
          ...attendance.map(({ user }) => user),
          ...requests.map(({ user }) => user),
        ].map((user) => [user.id, user]),
      );
      const legacyDays = new Set(
        schedules.map(({ userId, workDate }) => userId + ':' + dayKey(workDate)),
      );
      const attendanceDays = new Map(
        attendance
          .filter(
            (row) =>
              row.branchId ||
              row.warehouseId ||
              canReadCompany(principal) ||
              legacyDays.has(row.userId + ':' + dayKey(row.workDate)),
          )
          .map((row) => [row.userId + ':' + dayKey(row.workDate), row]),
      );
      const scheduleDays = groupBy(schedules, (row) => row.userId + ':' + dayKey(row.workDate));
      const personRequests = groupBy(requests, ({ userId }) => userId);

      return {
        month: query.month,
        employees: [...employeeMap.values()]
          .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'))
          .map((person) => {
            const days = [];
            const totals = {
              workedMinutes: 0,
              excusedMinutes: 0,
              unexcusedMinutes: 0,
              pendingMinutes: 0,
            };

            for (let day = first; day < dayKey(nextMonth); day = plusDays(day, 1)) {
              const key = person.id + ':' + day;
              const shifts = scheduleDays.get(key) ?? [];
              const record = attendanceDays.get(key);
              const dailyRequests = (personRequests.get(person.id) ?? []).filter(
                (item) =>
                  dayKey(item.workDate) === day ||
                  shifts.some((shift) => overlap(interval(shift), interval(item))),
              );

              if (!shifts.length && !record && !dailyRequests.length) {
                continue;
              }

              const hours = dailyHours(shifts, record, dailyRequests, now);

              totals.workedMinutes += hours.workedMinutes;
              totals.excusedMinutes += hours.excusedMinutes;
              totals.unexcusedMinutes += hours.unexcusedMinutes;
              totals.pendingMinutes += hours.pendingMinutes;
              days.push({
                day,
                hours,
                shifts,
                requests: dailyRequests,
                checkedInAt: record?.checkedInAt ?? null,
                checkedOutAt: record?.checkedOutAt ?? null,
                scheduledAbsence: !record && hours.unexcusedMinutes > 0,
              });
            }

            return { ...person, totals, days };
          }),
      };
    });
  }

  private weekShifts(
    tx: Prisma.TransactionClient,
    scope: { businessId: string; branchId: string | null; warehouseId: string | null },
    workDate: { gte: Date; lt: Date },
  ) {
    return tx.employeeSchedule.findMany({
      where: { ...scope, workDate, status: { not: 'CANCELLED' } },
      select: scheduleSelect,
      orderBy: [{ workDate: 'asc' }, { startsAt: 'asc' }],
    });
  }

  private checkVersion(
    plan: { version: number; publishedAt: Date | null } | null,
    expected: number,
  ) {
    if (plan?.publishedAt) {
      throw conflict(
        'PLAN_PUBLISHED',
        'Lịch đã công bố. Hãy xử lý thay đổi qua yêu cầu của nhân viên.',
      );
    }

    if ((plan?.version ?? 0) !== expected) {
      throw conflict(
        'PLAN_CHANGED',
        'Lịch đã được cập nhật. Hãy tải lại dữ liệu trước khi tiếp tục.',
      );
    }
  }

  private staffingIntervals(
    shifts: { userId: string; startsAt: Date; endsAt: Date }[],
    leave: { userId: string; startsAt: Date; endsAt: Date }[],
  ) {
    const byUser = groupBy(leave, ({ userId }) => userId);

    return shifts.flatMap((shift) =>
      subtract([interval(shift)], (byUser.get(shift.userId) ?? []).map(interval)).map((time) => ({
        userId: shift.userId,
        time,
      })),
    );
  }

  private meetsCoverage(
    required: Interval,
    minimum: number,
    effective: { userId: string; time: Interval }[],
  ) {
    const assignments = effective.flatMap(({ userId, time }) =>
      intersection(required, time).map((part) => ({ userId, part })),
    );
    const checkpoints = [
      ...new Set([required.start, ...assignments.flatMap(({ part }) => [part.start, part.end])]),
    ]
      .filter((instant) => instant < required.end)
      .sort((a, b) => a - b);

    for (const instant of checkpoints) {
      const present = new Set(
        assignments
          .filter(({ part }) => part.start <= instant && instant < part.end)
          .map(({ userId }) => userId),
      );

      if (present.size < minimum) {
        return false;
      }
    }

    return true;
  }

  private read<T>(principal: AuthPrincipal, action: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.core.run(principal, action, false, principal.businessId, false);
  }
}
