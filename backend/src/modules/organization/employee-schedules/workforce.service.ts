import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden, notFound } from '../../../common/http-errors.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type { AssignWeeklyShiftsDto, LocationWeekDto, MonthlyReportDto } from './workforce.dto.js';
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

  assign(principal: AuthPrincipal, body: AssignWeeklyShiftsDto) {
    const location = managerLocation(principal, body);

    if (!principal.managedLocation && !principal.permissions.includes('employee-schedules.write')) {
      throw forbidden('SHIFT_ASSIGNMENT_FORBIDDEN', 'Bạn không có quyền phân ca làm việc.');
    }

    const range = weekRange(body.week);
    const scope = { businessId: principal.businessId, ...locationFields(location) };

    return this.core.run(principal, async (tx) => {
      const place = await requireLocation(tx, scope.businessId, location);

      if (place.status !== 'ACTIVE') {
        invalid('Địa điểm phân ca đã ngừng hoạt động.');
      }

      const template = await tx.shiftTemplate.findFirst({
        where: {
          businessId: scope.businessId,
          id: body.templateId,
          OR: [
            locationFields(location),
            ...(canReadCompany(principal) ? [{ branchId: null, warehouseId: null }] : []),
          ],
        },
        select: { startTime: true, endTime: true },
      });

      if (!template) {
        throw notFound('SHIFT_TEMPLATE_NOT_FOUND', 'Không tìm thấy ca mẫu trong phạm vi phân ca.');
      }

      const timeError = sameDayWorkWindowError(template.startTime, template.endTime);

      if (timeError) {
        invalid(timeError);
      }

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
            startsAt: { lt: localTimestamp(dayKey(range.lt), '00:00') },
            endsAt: { gt: localTimestamp(body.week, '00:00') },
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
      const windows = body.weekdays.map((offset) => {
        const date = plusDays(body.week, offset);

        return {
          workDate: new Date(date),
          ...sameDayWindowTimes(date, template.startTime, template.endTime),
        };
      });
      const rows = [];
      let skipped = 0;

      for (const userId of body.userIds) {
        const schedules = existing.get(userId) ?? [];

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

          rows.push({ ...scope, userId, ...window });
        }
      }

      if (rows.length) {
        await tx.employeeSchedule.createMany({ data: rows });
      }

      return { assigned: rows.length, skipped };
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
