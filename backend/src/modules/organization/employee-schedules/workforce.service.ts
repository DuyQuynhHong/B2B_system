import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden, notFound } from '../../../common/http-errors.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type {
  AssignWeeklyShiftsDto,
  LocationDto,
  LocationWeekDto,
  MonthlyReportDto,
  UpdateWorkforceShiftDto,
  WorkforceCalendarDto,
} from './workforce.dto.js';
import {
  canReadCompany,
  locationFields,
  managerLocation,
  personSelect,
  requireLocation,
  roster,
} from './workforce-scope.js';
import {
  dailyHours,
  dayKey,
  interval,
  localDay,
  localTimestamp,
  overlap,
  plusDays,
  sameDayWindowTimes,
  sameDayWorkWindowError,
  weekRange,
} from './workforce-time.js';

const scheduleSelect = {
  id: true,
  userId: true,
  workDate: true,
  startsAt: true,
  endsAt: true,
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

function assignmentDates({ week, from, to, weekdays }: AssignWeeklyShiftsDto) {
  if (from && !week && !to && !weekdays?.length) {
    return [from];
  }

  const hasWeek = Boolean(week && !from && !to);
  const hasRange = Boolean(!week && from && to);

  if (!weekdays?.length || (!hasWeek && !hasRange)) {
    invalid('Chọn ngày làm hoặc chọn các thứ trong tuần tới.');
  }

  const today = localDay();
  const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const nextWeek = plusDays(today, 7 - daysSinceMonday);

  if ((week ?? from) !== nextWeek || (hasRange && to !== plusDays(nextWeek, 6))) {
    invalid('Chỉ có thể phân ca theo tuần cho tuần tới.');
  }

  return weekdays.map((weekday) => plusDays(nextWeek, weekday)).sort();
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

  week(principal: AuthPrincipal, query: LocationWeekDto) {
    const location = managerLocation(principal, query);
    const workDate = weekRange(query.week);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.read(principal, async (tx) => {
      await requireLocation(tx, scope.businessId, location);
      const employees = await roster(tx, scope.businessId, location);
      const shifts = await this.weekShifts(tx, scope, workDate);

      return { employees, shifts };
    });
  }

  private assertCanAssign(principal: AuthPrincipal) {
    if (!principal.managedLocation && !principal.permissions.includes('employee-schedules.write')) {
      throw forbidden('SHIFT_ASSIGNMENT_FORBIDDEN', 'Bạn không có quyền phân ca làm việc.');
    }
  }

  assignmentRoster(principal: AuthPrincipal, query: LocationDto) {
    this.assertCanAssign(principal);
    const location = managerLocation(principal, query);

    return this.read(principal, (tx) => roster(tx, principal.businessId, location, true));
  }

  calendar(principal: AuthPrincipal, { from, to, kind, locationId }: WorkforceCalendarDto) {
    if (Boolean(kind) !== Boolean(locationId) || to < from || to > plusDays(from, 41)) {
      invalid('Chọn địa điểm và khoảng xem lịch hợp lệ, tối đa 42 ngày.');
    }

    const location =
      kind && locationId
        ? managerLocation(principal, { kind, locationId })
        : principal.managedLocation;

    if (!location && !canReadCompany(principal)) {
      throw forbidden('WORK_LOCATION_FORBIDDEN', 'Bạn không có quyền xem dữ liệu nhân sự.');
    }

    const canSeeContact = Boolean(
      principal.managedLocation ||
      principal.permissions.includes('employee-schedules.write') ||
      principal.permissions.includes('users.read'),
    );

    return this.read(principal, async (tx) => {
      const range = { gte: new Date(from), lte: new Date(to) };
      const shifts = await tx.employeeSchedule.findMany({
        where: {
          businessId: principal.businessId,
          ...(location && locationFields(location)),
          workDate: range,
        },
        orderBy: [{ workDate: 'asc' }, { startsAt: 'asc' }, { id: 'asc' }],
        include: { users: { select: { ...personSelect, ...(canSeeContact && { phone: true }) } } },
      });
      const now = new Date();
      const endedShifts = shifts.filter(
        ({ status, endsAt }) => status === 'SCHEDULED' && endsAt <= now,
      );
      const attendance = endedShifts.length
        ? await tx.staffAttendance.findMany({
            where: {
              businessId: principal.businessId,
              userId: { in: [...new Set(endedShifts.map(({ userId }) => userId))] },
              workDate: range,
              checkedOutAt: { not: null, lte: now },
              ...(location && {
                OR: [locationFields(location), { branchId: null, warehouseId: null }],
              }),
            },
            select: {
              userId: true,
              workDate: true,
              branchId: true,
              warehouseId: true,
              checkedInAt: true,
              checkedOutAt: true,
            },
          })
        : [];
      const attendanceByDay = new Map(
        attendance.map((row) => [row.userId + ':' + dayKey(row.workDate), row]),
      );
      const completedFromAttendance = new Set<string>();

      for (const shift of endedShifts) {
        const record = attendanceByDay.get(shift.userId + ':' + dayKey(shift.workDate));

        if (!record?.checkedOutAt || record.checkedOutAt <= record.checkedInAt) {
          continue;
        }

        const matchesLocation =
          (record.branchId === shift.branchId && record.warehouseId === shift.warehouseId) ||
          (!record.branchId && !record.warehouseId);
        const recorded = {
          start: record.checkedInAt.getTime(),
          end: record.checkedOutAt.getTime(),
        };

        if (matchesLocation && overlap(interval(shift), recorded)) {
          completedFromAttendance.add(shift.id);
        }
      }

      const holidays = await tx.holiday.findMany({
        where: { businessId: principal.businessId, holidayDate: range, isActive: true },
        select: { holidayDate: true, name: true },
      });

      return {
        shifts: shifts.map((shift) => ({
          ...shift,
          isCompleted: shift.status === 'COMPLETED' || completedFromAttendance.has(shift.id),
        })),
        holidays,
      };
    });
  }

  assign(principal: AuthPrincipal, body: AssignWeeklyShiftsDto) {
    this.assertCanAssign(principal);
    const location = managerLocation(principal, body);
    const dates = assignmentDates(body);

    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.core.run(principal, async (tx) => {
      const place = await requireLocation(tx, scope.businessId, location);

      if (place.status !== 'ACTIVE') {
        invalid('Địa điểm phân ca đã ngừng hoạt động.');
      }

      const template = await this.assignmentTemplate(tx, principal, location, body.templateId);

      const employees = new Map(
        (await roster(tx, scope.businessId, location)).map((person) => [person.id, person]),
      );

      if (body.userIds.some((id) => !employees.has(id))) {
        invalid('Chỉ phân ca cho nhân viên đang làm việc tại địa điểm này.');
      }

      const existing = groupBy(
        await tx.employeeSchedule.findMany({
          where: {
            businessId: scope.businessId,
            userId: { in: body.userIds },
            status: { not: 'CANCELLED' },
            startsAt: { lt: localTimestamp(plusDays(dates.at(-1)!, 1), '00:00') },
            endsAt: { gt: localTimestamp(dates[0]!, '00:00') },
          },
          select: {
            userId: true,
            branchId: true,
            warehouseId: true,
            workDate: true,
            startsAt: true,
            endsAt: true,
          },
        }),
        ({ userId }) => userId,
      );
      const windows = dates.map((date) => ({
        workDate: new Date(date),
        ...sameDayWindowTimes(date, template.startTime, template.endTime),
      }));
      const rows: Prisma.EmployeeScheduleCreateManyInput[] = [];
      let skipped = 0;

      for (const userId of body.userIds) {
        const schedules = existing.get(userId) ?? [];
        const series =
          body.from && body.to
            ? {
                seriesId: randomUUID(),
                seriesStart: new Date(body.from),
                seriesEnd: new Date(body.to),
                seriesWeekdays: [...(body.weekdays ?? [])].sort(),
              }
            : {};

        for (const window of windows) {
          const time = interval(window);
          const duplicate = schedules.some(
            (item) =>
              item.branchId === scope.branchId &&
              item.warehouseId === scope.warehouseId &&
              dayKey(item.workDate) === dayKey(window.workDate) &&
              item.startsAt.getTime() === time.start &&
              item.endsAt.getTime() === time.end,
          );

          if (duplicate) {
            skipped += 1;
            continue;
          }

          if (schedules.some((item) => overlap(time, interval(item)))) {
            throw conflict(
              'SCHEDULE_OVERLAP',
              employees.get(userId)!.fullName +
                ' có ca trùng giờ ngày ' +
                dayKey(window.workDate) +
                '.',
            );
          }

          rows.push({ ...scope, userId, shiftName: template.name, ...window, ...series });
        }
      }

      if (rows.length) {
        await tx.employeeSchedule.createMany({ data: rows });
      }

      return { assigned: rows.length, skipped };
    });
  }

  private async assignmentTemplate(
    tx: Prisma.TransactionClient,
    principal: AuthPrincipal,
    location: ReturnType<typeof managerLocation>,
    id: string,
  ) {
    const template = await tx.shiftTemplate.findFirst({
      where: {
        businessId: principal.businessId,
        id,
        OR: [
          locationFields(location),
          ...(canReadCompany(principal) ? [{ branchId: null, warehouseId: null }] : []),
        ],
      },
      select: { name: true, startTime: true, endTime: true },
    });

    if (!template) {
      throw notFound('SHIFT_TEMPLATE_NOT_FOUND', 'Không tìm thấy ca mẫu trong phạm vi phân ca.');
    }

    const timeError = sameDayWorkWindowError(template.startTime, template.endTime);

    if (timeError) {
      invalid(timeError);
    }

    return template;
  }

  private async scheduledAssignment(
    tx: Prisma.TransactionClient,
    principal: AuthPrincipal,
    id: string,
  ) {
    const schedule = await tx.employeeSchedule.findFirst({
      where: {
        id,
        businessId: principal.businessId,
        ...(principal.managedLocation ? locationFields(principal.managedLocation) : {}),
      },
    });
    const kind = schedule?.branchId ? 'branches' : 'warehouses';
    const locationId = schedule?.branchId ?? schedule?.warehouseId;

    if (!schedule || !locationId) {
      throw notFound('SCHEDULE_NOT_FOUND', 'Không tìm thấy ca làm việc.');
    }

    const location = managerLocation(principal, { kind, locationId });

    if (schedule.status !== 'SCHEDULED') {
      throw conflict('SCHEDULE_NOT_EDITABLE', 'Chỉ sửa hoặc gỡ ca đang ở trạng thái đã phân ca.');
    }

    return { schedule, location };
  }

  updateAssignment(principal: AuthPrincipal, id: string, body: UpdateWorkforceShiftDto) {
    this.assertCanAssign(principal);

    return this.core.run(principal, async (tx) => {
      const { schedule, location } = await this.scheduledAssignment(tx, principal, id);
      const { businessId } = principal;
      const place = await requireLocation(tx, businessId, location);

      if (place.status !== 'ACTIVE') {
        invalid('Địa điểm phân ca đã ngừng hoạt động.');
      }

      if (body.userId !== schedule.userId || body.workDate !== dayKey(schedule.workDate)) {
        const employees = await roster(tx, businessId, location);

        if (!employees.some(({ id: employeeId }) => employeeId === body.userId)) {
          invalid('Chỉ phân ca cho nhân viên đang làm việc tại địa điểm này.');
        }
      }

      const template = body.templateId
        ? await this.assignmentTemplate(tx, principal, location, body.templateId)
        : null;
      const workDate = new Date(body.workDate);
      const offset = workDate.getTime() - schedule.workDate.getTime();
      const times = template
        ? sameDayWindowTimes(body.workDate, template.startTime, template.endTime)
        : {
            startsAt: new Date(schedule.startsAt.getTime() + offset),
            endsAt: new Date(schedule.endsAt.getTime() + offset),
          };

      if (
        body.userId === schedule.userId &&
        !offset &&
        times.startsAt.getTime() === schedule.startsAt.getTime() &&
        times.endsAt.getTime() === schedule.endsAt.getTime() &&
        (!template || template.name === schedule.shiftName)
      ) {
        return schedule;
      }

      if (localDay(times.startsAt) !== body.workDate || localDay(times.endsAt) !== body.workDate) {
        invalid('Chọn một ca mẫu có giờ bắt đầu và kết thúc trong cùng ngày.');
      }

      const overlapping = await tx.employeeSchedule.findFirst({
        where: {
          businessId,
          userId: body.userId,
          id: { not: id },
          status: { not: 'CANCELLED' },
          startsAt: { lt: times.endsAt },
          endsAt: { gt: times.startsAt },
        },
        select: { id: true },
      });

      if (overlapping) {
        throw conflict('SCHEDULE_OVERLAP', 'Nhân viên có ca làm trùng giờ trong ngày này.');
      }

      return tx.employeeSchedule.update({
        where: { id },
        data: {
          userId: body.userId,
          workDate,
          ...times,
          shiftName: template?.name ?? schedule.shiftName,
          seriesId: null,
          seriesStart: null,
          seriesEnd: null,
          seriesWeekdays: [],
          updatedAt: new Date(),
        },
      });
    });
  }

  deleteAssignment(principal: AuthPrincipal, id: string) {
    this.assertCanAssign(principal);

    return this.core.run(principal, async (tx) => {
      await this.scheduledAssignment(tx, principal, id);
      await tx.employeeSchedule.delete({ where: { id } });

      return { deleted: true };
    });
  }

  stopRecurring(principal: AuthPrincipal, id: string, from: string) {
    this.assertCanAssign(principal);

    return this.core.run(principal, async (tx) => {
      const { schedule, location } = await this.scheduledAssignment(tx, principal, id);

      if (!schedule.seriesId || !schedule.seriesStart || !schedule.seriesEnd) {
        throw conflict('SCHEDULE_NOT_RECURRING', 'Ca làm việc này không thuộc lịch lặp.');
      }

      const date = new Date(from);

      if (date < schedule.seriesStart || date > schedule.seriesEnd) {
        invalid('Ngày dừng phải nằm trong khoảng lặp.');
      }

      const series = {
        businessId: principal.businessId,
        ...locationFields(location),
        userId: schedule.userId,
        seriesId: schedule.seriesId,
      };
      const { count } = await tx.employeeSchedule.deleteMany({
        where: { ...series, workDate: { gte: date }, status: 'SCHEDULED' },
      });

      await tx.employeeSchedule.updateMany({
        where: { ...series, workDate: { lt: date } },
        data: { seriesEnd: new Date(plusDays(from, -1)) },
      });

      return { removed: count };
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
      const employeeMap = new Map(
        [
          ...currentEmployees,
          ...schedules.map(({ users }) => users),
          ...attendance.map(({ user }) => user),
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

      return {
        month: query.month,
        employees: [...employeeMap.values()]
          .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'))
          .map((person) => {
            const days = [];
            const totals = { workedMinutes: 0, missingMinutes: 0 };

            for (let day = first; day < dayKey(nextMonth); day = plusDays(day, 1)) {
              const key = person.id + ':' + day;
              const shifts = scheduleDays.get(key) ?? [];
              const record = attendanceDays.get(key);

              if (!shifts.length && !record) {
                continue;
              }

              const hours = dailyHours(shifts, record, now);

              totals.workedMinutes += hours.workedMinutes;
              totals.missingMinutes += hours.missingMinutes;
              days.push({
                day,
                hours,
                shifts,
                checkedInAt: record?.checkedInAt ?? null,
                checkedOutAt: record?.checkedOutAt ?? null,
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

  private read<T>(principal: AuthPrincipal, action: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.core.run(principal, action, false, principal.businessId, false);
  }
}
