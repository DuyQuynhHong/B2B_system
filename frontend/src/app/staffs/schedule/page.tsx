'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { ChevronLeft, ChevronRight, Repeat, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { addDays, calendarDate, displayDay, staffDate } from '@/app/staff/staff-workspace';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { appRoutes } from '@/lib/routes';
import { managedWorkspaceHome } from '@/features/workspace/managed-workspace';
import { shiftAttendanceReason, shiftStatus } from '@/features/workspace/shift-attendance';
import {
  displayMinutes,
  useWorkCalendar,
  workWindowLabel,
  type ScheduleAssignment,
} from '@/features/workspace/workforce-api';
import { canAccessWorkspacePage } from '@/features/workspace/workspace-access';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';

import { ShiftTemplatesButton } from '../workforce/shift-templates';
import { WeeklyAssignmentButton } from '../workforce/weekly-assignment';
import { ScheduleDrawer } from './schedule-drawer';

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const calendarMonth = new Intl.DateTimeFormat('vi-VN', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function StaffSchedulePage() {
  const today = staffDate();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [search, setSearch] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [status, setStatus] = useState('ALL');
  const workspaceLocation = useWorkspaceLocation();
  const user = useAuthStore((state) => state.session?.user);
  const location = user?.managedLocation ?? workspaceLocation;
  const canViewWorkforce = user && canAccessWorkspacePage(user, appRoutes.staffWorkforce);
  const [drawer, setDrawer] = useState<{
    day: string;
    scheduleId: string | null;
    scope?: string;
  } | null>(null);
  const openDrawer = drawer?.scope === location?.id ? drawer : null;
  const calendarDays = useMemo(() => {
    const firstDay = `${month}-01`;
    const mondayOffset = (calendarDate(firstDay).getUTCDay() + 6) % 7;
    const start = addDays(firstDay, -mondayOffset);

    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
  }, [month]);
  const from = calendarDays[0]!;
  const to = calendarDays[calendarDays.length - 1]!;
  const schedules = useWorkCalendar(
    from,
    to,
    location ? { kind: location.kind, locationId: location.id } : undefined,
    Boolean(canViewWorkforce),
  );
  const shifts = schedules.data?.shifts ?? [];
  const names = new Map(shifts.map(({ userId, users }) => [userId, users.fullName]));
  const keyword = search.trim().toLocaleLowerCase('vi');
  const byDate = new Map<string, ScheduleAssignment[]>();
  const allSchedules: ScheduleAssignment[] = shifts.map(({ users, ...schedule }) => ({
    ...schedule,
    workDate: schedule.workDate.slice(0, 10),
    seriesStart: schedule.seriesStart?.slice(0, 10) ?? '',
    seriesEnd: schedule.seriesEnd?.slice(0, 10) ?? '',
    shiftName: schedule.shiftName ?? 'Ca làm việc',
    employee: users.fullName || 'Nhân viên',
    phone: users.phone ?? '',
    hours: workWindowLabel(schedule.startsAt, schedule.endsAt),
  }));

  allSchedules.forEach((schedule) => {
    const rows = byDate.get(schedule.workDate) ?? [];

    rows.push(schedule);
    byDate.set(schedule.workDate, rows);
  });
  const filteredSchedules = allSchedules.filter((schedule) => {
    const label = `${schedule.employee} ${schedule.shiftName} ${schedule.hours}`;
    const matchesSearch = label.toLocaleLowerCase('vi').includes(keyword);
    const matchesStatus = status === 'ALL' || schedule.attendance.status === status;
    const matchesEmployee = !employeeId || schedule.userId === employeeId;

    return matchesSearch && matchesStatus && matchesEmployee;
  });

  const changeMonth = (offset: number) => {
    const date = calendarDate(`${month}-01`);

    date.setUTCMonth(date.getUTCMonth() + offset);
    setMonth(date.toISOString().slice(0, 7));
    setDrawer(null);
  };

  function showAssignedWeek(day: string) {
    setMonth(day.slice(0, 7));
    setSearch('');
    setEmployeeId('');
    setStatus('ALL');
  }

  const schedulesByDate = new Map<string, typeof filteredSchedules>();

  filteredSchedules.forEach((schedule) => {
    schedulesByDate.set(schedule.workDate, [
      ...(schedulesByDate.get(schedule.workDate) ?? []),
      schedule,
    ]);
  });
  const holidayDates = new Map(
    (schedules.data?.holidays ?? []).map(({ holidayDate, name }) => [
      holidayDate.slice(0, 10),
      name,
    ]),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Lịch làm">
      <div className="ikiot-inner-page staffs-page staffs-schedule-page">
        <div className="ikiot-breadcrumb">
          <a
            className="breadcrumb-home"
            href={
              user?.managedLocation
                ? managedWorkspaceHome(user.managedLocation.kind)
                : appRoutes.dashboard
            }
          >
            Trang chủ
          </a>
          <span>›</span>
          {user?.managedLocation ? (
            <span>Nhân viên</span>
          ) : (
            <a className="breadcrumb-home" href="/staffs">
              Nhân viên
            </a>
          )}
          <span>›</span>
          Lịch làm
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              <WorkspacePageTitle title="Lịch làm việc" />
            </h1>
            <p className="text-sm text-muted">Quản lý lịch làm việc và phân ca cho nhân viên</p>
          </div>
          <div className="ikiot-heading-actions">
            {canViewWorkforce ? (
              <>
                <ShiftTemplatesButton
                  scope={
                    location
                      ? { kind: location.kind, locationId: location.id }
                      : { kind: 'company' }
                  }
                />
                <WeeklyAssignmentButton
                  label="Phân ca mới"
                  location={location ? { kind: location.kind, locationId: location.id } : undefined}
                  onAssigned={showAssignedWeek}
                />
              </>
            ) : null}
          </div>
        </div>

        <section className="ikiot-report-card staffs-card mt-6 min-h-[640px] p-4 lg:p-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  className="icon-button"
                  onClick={() => changeMonth(-1)}
                  title="Tháng trước"
                  type="button"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  className="btn min-w-[168px] justify-center font-semibold capitalize"
                  type="button"
                >
                  {calendarMonth.format(calendarDate(`${month}-01`))}
                </button>
                <button
                  className="icon-button"
                  onClick={() => changeMonth(1)}
                  title="Tháng sau"
                  type="button"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative min-w-48 max-w-xs">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    className="input h-9 pl-9"
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tìm nhân viên, ca..."
                    value={search}
                  />
                </label>
                <SearchFilter
                  ariaLabel="Lọc theo nhân viên"
                  onChange={setEmployeeId}
                  options={[
                    { value: '', label: 'Tất cả nhân viên' },
                    ...Array.from(names, ([value, label]) => ({ value, label })),
                  ]}
                  triggerClassName="input h-9 w-40"
                  value={employeeId}
                />
                <SearchFilter
                  ariaLabel="Lọc theo trạng thái ca làm"
                  onChange={setStatus}
                  options={[
                    { value: 'ALL', label: 'Tất cả trạng thái' },
                    ...Object.entries(shiftStatus).map(([value, { label }]) => ({ value, label })),
                  ]}
                  triggerClassName="input h-9 w-36"
                  value={status}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="font-medium text-foreground">Chú thích:</span>
              <span className="inline-flex items-center gap-2">
                <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-medium">
                  Lễ
                </span>
                Ngày lễ
              </span>
              {Object.entries(shiftStatus).map(([value, { label, className, icon: Icon }]) => (
                <span className="inline-flex items-center gap-2" key={value}>
                  <span className={`grid size-4 place-items-center rounded border ${className}`}>
                    {Icon ? <Icon aria-hidden="true" className="size-3" /> : null}
                  </span>
                  {label}
                </span>
              ))}
            </div>

            {schedules.isError ? (
              <p className="error-block" role="alert">
                {schedules.error.message}
              </p>
            ) : null}
            <div className="overflow-x-auto rounded-lg border">
              <div className="grid min-w-[600px] grid-cols-7 border-b bg-surface-hover">
                {WEEK_DAYS.map((day) => (
                  <div className="py-2 text-center text-xs font-medium text-muted" key={day}>
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid min-w-[600px] grid-cols-7" aria-label="Lịch làm việc theo tháng">
                {calendarDays.map((key, index) => {
                  const daySchedules = schedulesByDate.get(key) ?? [];
                  const isCurrentMonth = key.startsWith(month);
                  const isSunday = index % 7 === 6;
                  const holidayName = holidayDates.get(key);

                  return (
                    <div
                      className={`min-h-[110px] min-w-0 border-b border-r p-1.5 ${!isCurrentMonth ? 'bg-surface-hover/70' : ''} ${isSunday ? 'bg-rose-500/5' : ''}`}
                      data-date={key}
                      key={key}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <button
                          aria-label={`Xem lịch ngày ${displayDay(key)}`}
                          className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-medium ${key === today ? 'bg-primary text-primary-foreground' : ''} ${!isCurrentMonth ? 'text-muted' : ''}`}
                          onClick={() =>
                            setDrawer({ day: key, scheduleId: null, scope: location?.id })
                          }
                          type="button"
                        >
                          {Number(key.slice(8))}
                        </button>
                        {daySchedules.length ? (
                          <span className="ml-auto text-[10px] whitespace-nowrap text-muted">
                            {daySchedules.length} ca
                          </span>
                        ) : null}
                        {isSunday ? (
                          <span className="rounded bg-rose-500/15 px-1 py-0.5 text-[9px] font-medium text-rose-700 dark:text-rose-300">
                            CN
                          </span>
                        ) : null}
                      </div>
                      {holidayName ? (
                        <div className="mt-1 truncate rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-medium text-amber-800 dark:text-amber-200">
                          {holidayName}
                        </div>
                      ) : null}
                      <div className="mt-1 flex flex-col gap-0.5">
                        {daySchedules.map((schedule) => {
                          const { attendance } = schedule;
                          const { label, className, icon: Icon } = shiftStatus[attendance.status];
                          const details = [
                            schedule.employee,
                            schedule.shiftName,
                            schedule.hours,
                            label,
                            shiftAttendanceReason(attendance),
                            attendance.missingMinutes > 0 &&
                              `Thiếu ${displayMinutes(attendance.missingMinutes)}`,
                            schedule.seriesId && 'Lặp lại',
                          ]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <button
                              aria-label={details}
                              className={`flex min-w-0 items-center gap-1 rounded border px-1.5 py-0.5 text-left text-[10px] leading-tight hover:ring-1 hover:ring-current ${className}`}
                              key={schedule.id}
                              onClick={() =>
                                setDrawer({
                                  day: key,
                                  scheduleId: schedule.id,
                                  scope: location?.id,
                                })
                              }
                              title={details}
                              type="button"
                            >
                              {Icon ? (
                                <Icon aria-hidden="true" className="size-3 shrink-0" />
                              ) : null}
                              <span className="min-w-0 flex-1 truncate">
                                <strong>{schedule.employee}</strong> · {schedule.hours}
                              </span>
                              {schedule.seriesId ? (
                                <Repeat aria-hidden="true" className="size-3 shrink-0" />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {!filteredSchedules.length && schedules.isSuccess ? (
              <p className="py-4 text-center text-sm text-muted">
                Không có lịch làm việc trong tháng này.
              </p>
            ) : null}
          </div>
        </section>
        {openDrawer ? (
          <ScheduleDrawer
            day={openDrawer.day}
            holiday={holidayDates.get(openDrawer.day)}
            onAssigned={(day) => {
              showAssignedWeek(day);

              if (day !== openDrawer.day) {
                setDrawer({ ...openDrawer, day });
              }
            }}
            onClose={() => setDrawer(null)}
            onSelect={(scheduleId) => setDrawer({ ...openDrawer, scheduleId })}
            rows={byDate.get(openDrawer.day) ?? []}
            scheduleId={openDrawer.scheduleId}
          />
        ) : null}
      </div>
    </ProtectedAuthShell>
  );
}
