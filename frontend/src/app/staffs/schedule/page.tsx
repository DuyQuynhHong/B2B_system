'use client';

import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { appRoutes } from '@/lib/routes';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';
import { canAccessWorkspacePage } from '@/features/workspace/workspace-access';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';

import { ShiftTemplatesButton } from '../workforce/shift-templates';
import { WorkforcePanel } from '../workforce/workforce-panel';
import { StaffRequestReview } from './staff-request-review';

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const calendarDay = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' });
const vietnamDay = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

async function calendarRecords(resource: string, query: Record<string, string> = {}) {
  const limit = 100;
  const first = await listResource(resource, { ...query, page: 1, limit });
  const rows = [...first.data];

  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const next = await listResource(resource, { ...query, page, limit });

    rows.push(...next.data);
  }

  return rows;
}

function dateKey(date: Date) {
  return calendarDay.format(date);
}

function formatMonth(date: Date) {
  return date.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
}

function formatTime(value: unknown) {
  return new Date(String(value)).toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

function isToday(date: Date) {
  return dateKey(date) === vietnamDay.format(new Date());
}

export default function StaffSchedulePage() {
  const [month, setMonth] = useState(() => new Date());
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [planOpen, setPlanOpen] = useState(false);
  const location = useWorkspaceLocation();
  const user = useAuthStore((state) => state.session?.user);
  const canViewWeeklyPlan = user && canAccessWorkspacePage(user, appRoutes.staffWorkforce);
  const users = useQuery({
    queryKey: ['users', 'schedule'],
    queryFn: () => calendarRecords('users'),
  });
  const calendarDays = useMemo(() => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const start = new Date(firstDay);

    start.setDate(firstDay.getDate() - mondayOffset);

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);

      date.setDate(start.getDate() + index);

      return date;
    });
  }, [month]);
  const from = dateKey(calendarDays[0]!);
  const to = dateKey(calendarDays[calendarDays.length - 1]!);
  const schedules = useQuery({
    queryKey: ['employee-schedules', from, to],
    queryFn: () => calendarRecords('employee-schedules', { from, to }),
  });
  const holidays = useQuery({
    queryKey: ['holidays', 'schedule', from, to],
    queryFn: () => calendarRecords('holidays', { from, to, isActive: 'true' }),
  });
  const names = new Map((users.data ?? []).map(({ id, fullName }) => [id, String(fullName ?? '')]));
  const keyword = search.trim().toLocaleLowerCase('vi');
  const filteredSchedules = (schedules.data ?? []).filter((schedule) => {
    const label = [
      names.get(String(schedule.userId)),
      formatTime(schedule.startsAt),
      formatTime(schedule.endsAt),
    ].join(' ');
    const matchesSearch = label.toLocaleLowerCase('vi').includes(keyword);
    const matchesStatus = status === 'ALL' || String(schedule.status ?? '') === status;

    return matchesSearch && matchesStatus;
  });

  const changeMonth = (offset: number) => {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  };

  const schedulesByDate = new Map<string, RetailRecord[]>();

  filteredSchedules.forEach((schedule) => {
    const key = String(schedule.workDate ?? '').slice(0, 10);

    schedulesByDate.set(key, [...(schedulesByDate.get(key) ?? []), schedule]);
  });
  const holidayDates = new Map(
    (holidays.data ?? []).map((holiday) => [
      String(holiday.holidayDate ?? '').slice(0, 10),
      String(holiday.name ?? 'Ngày lễ'),
    ]),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Lịch làm">
      <div className="ikiot-inner-page staffs-page staffs-schedule-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          <a className="breadcrumb-home" href="/staffs">
            Nhân viên
          </a>
          <span>›</span>
          Lịch làm
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Lịch làm việc</h1>
            <p className="text-sm text-muted">Quản lý lịch làm việc và phân ca cho nhân viên</p>
          </div>
          <div className="ikiot-heading-actions">
            <StaffRequestReview />
            {canViewWeeklyPlan ? (
              <>
                <ShiftTemplatesButton
                  scope={
                    location
                      ? { kind: location.kind, locationId: location.id }
                      : { kind: 'company' }
                  }
                />
                <button className="btn btn-primary" onClick={() => setPlanOpen(true)} type="button">
                  <Plus className="size-4" aria-hidden="true" /> Phân ca tuần
                </button>
              </>
            ) : null}
          </div>
        </div>

        <Modal
          className="sm:max-w-6xl"
          onClose={() => setPlanOpen(false)}
          open={Boolean(canViewWeeklyPlan && planOpen)}
          title="Phân ca tuần"
        >
          <WorkforcePanel weeklyOnly />
        </Modal>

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
                  {formatMonth(month)}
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
                  ariaLabel="Lọc theo trạng thái ca làm"
                  onChange={setStatus}
                  options={[
                    { value: 'ALL', label: 'Tất cả trạng thái' },
                    { value: 'SCHEDULED', label: 'Đã phân ca' },
                    { value: 'COMPLETED', label: 'Hoàn thành' },
                    { value: 'CANCELLED', label: 'Đã hủy' },
                  ]}
                  triggerClassName="input h-9 w-36"
                  value={status}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="font-medium text-foreground">Chú thích:</span>
              <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-medium">
                Lễ
              </span>
              <span>Ngày lễ</span>
            </div>

            {schedules.isError ? (
              <p className="error-block" role="alert">
                {schedules.error.message}
              </p>
            ) : null}
            <div className="overflow-hidden rounded-lg border">
              <div className="grid grid-cols-7 border-b bg-surface-hover">
                {WEEK_DAYS.map((day) => (
                  <div className="py-2 text-center text-xs font-medium text-muted" key={day}>
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarDays.map((date) => {
                  const key = dateKey(date);
                  const daySchedules = schedulesByDate.get(key) ?? [];
                  const isCurrentMonth = date.getMonth() === month.getMonth();
                  const isSunday = date.getDay() === 0;
                  const holidayName = holidayDates.get(key);

                  return (
                    <div
                      className={`min-h-[110px] border-b border-r p-1.5 ${!isCurrentMonth ? 'bg-surface-hover/70' : ''} ${isSunday ? 'bg-rose-500/5' : ''}`}
                      key={key}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-medium ${isToday(date) ? 'bg-primary text-primary-foreground' : ''} ${!isCurrentMonth ? 'text-muted' : ''}`}
                        >
                          {date.getDate()}
                        </span>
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
                        {daySchedules.map((schedule) => (
                          <div
                            className="truncate rounded bg-primary/10 px-1 py-0.5 text-[10px] text-primary"
                            key={schedule.id}
                            title={`${names.get(String(schedule.userId)) ?? 'Nhân viên'} · ${formatTime(schedule.startsAt)}–${formatTime(schedule.endsAt)}`}
                          >
                            {formatTime(schedule.startsAt)}–{formatTime(schedule.endsAt)} ·{' '}
                            {names.get(String(schedule.userId)) || 'Nhân viên'}
                          </div>
                        ))}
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
      </div>
    </ProtectedAuthShell>
  );
}
