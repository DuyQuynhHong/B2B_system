'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, LogIn, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { notify } from '@/components/ui/action-feedback';
import { postResourceAction } from '@/features/workspace/retail.api';
import { statusLabels } from '@/features/workspace/workforce-api';
import { staffRoutes } from '@/lib/routes';

import {
  addDays,
  calendarDate,
  displayDay,
  effectiveWorkWindows,
  staffDate,
  staffTime,
  useAttendance,
  useAttendanceHistory,
  useStaffSchedules,
  weekStart,
  type Attendance,
  type AttendanceLeave,
  type StaffSchedule,
} from '../../staff-workspace';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
const badgeColors = {
  onTime: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  warning: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
  neutral: 'bg-surface-hover text-foreground',
  holiday: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
};

function monthStart(day: string) {
  return day.slice(0, 7) + '-01';
}

function shiftMonth(month: string, amount: number) {
  const date = calendarDate(month);

  date.setUTCMonth(date.getUTCMonth() + amount);

  return date.toISOString().slice(0, 10);
}

function formatDuration(ms: number) {
  const minutes = Math.floor(ms / minuteMs);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  return hours ? hours + 'g ' + remainder + 'p' : remainder + 'p';
}

function AttendancePill({ label, tone }: { label: string; tone: keyof typeof badgeColors }) {
  return (
    <span
      className={
        'inline-block w-fit max-w-full rounded-full px-2 py-1 text-xs font-medium wrap-anywhere ' +
        badgeColors[tone]
      }
    >
      {label}
    </span>
  );
}

function DayAttendance({
  attendance,
  shifts,
  leave,
  active,
  missingCheckout,
  now,
}: {
  attendance: Attendance;
  shifts: StaffSchedule[];
  leave: AttendanceLeave[];
  active: boolean;
  missingCheckout: boolean;
  now: Date;
}) {
  const checkIn = Date.parse(attendance.checkedInAt);
  const checkOut = attendance.checkedOutAt ? Date.parse(attendance.checkedOutAt) : null;
  const end = checkOut ?? (active ? now.getTime() : null);
  const firstStart = shifts.length ? Date.parse(shifts[0].startsAt) : null;
  let lastEnd = firstStart;
  let breakMs = 0;

  for (const shift of shifts) {
    const shiftStart = Date.parse(shift.startsAt);
    const previousEnd = lastEnd ?? shiftStart;

    if (end !== null) {
      breakMs += Math.max(0, Math.min(end, shiftStart) - Math.max(checkIn, previousEnd));
    }

    lastEnd = Math.max(previousEnd, Date.parse(shift.endsAt));
  }

  const expected = effectiveWorkWindows(shifts, leave);
  const expectedStart = expected[0]?.[0];
  const expectedEnd = expected.length ? Math.max(...expected.map(([, end]) => end)) : undefined;

  const late =
    expectedStart !== undefined &&
    Math.floor(checkIn / minuteMs) > Math.floor(expectedStart / minuteMs);
  const early =
    checkOut !== null &&
    expectedEnd !== undefined &&
    Math.floor(checkOut / minuteMs) < Math.floor(expectedEnd / minuteMs);
  const daysLater =
    checkOut === null
      ? 0
      : (Date.parse(staffDate(new Date(checkOut))) - Date.parse(attendance.workDate)) / dayMs;

  return (
    <div className="grid gap-1.5">
      <AttendancePill
        label={'Vào ' + staffTime(attendance.checkedInAt) + (late ? ' · Muộn' : '')}
        tone={late ? 'warning' : expectedStart === undefined ? 'neutral' : 'onTime'}
      />
      {attendance.checkedOutAt ? (
        <AttendancePill
          label={
            'Ra ' +
            staffTime(attendance.checkedOutAt) +
            (early ? ' · Sớm' : '') +
            (daysLater > 0 ? ' (+' + daysLater + ' ngày)' : '')
          }
          tone={early ? 'warning' : expectedEnd === undefined ? 'neutral' : 'onTime'}
        />
      ) : missingCheckout ? (
        <AttendancePill label="Không check-out" tone="warning" />
      ) : null}
      {end !== null ? (
        <dl className="grid gap-0.5 text-xs text-muted">
          <div>
            <dt className="inline">Làm </dt>
            <dd className="inline font-medium text-foreground">
              {formatDuration(Math.max(0, end - checkIn - breakMs))}
            </dd>
          </div>
          {shifts.length ? (
            <div>
              <dt className="inline">Nghỉ theo ca </dt>
              <dd className="inline font-medium text-foreground">{formatDuration(breakMs)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}

export default function StaffCheckInPage() {
  const [now, setNow] = useState(() => new Date());
  const today = staffDate(now);
  const [month, setMonth] = useState(() => monthStart(today));
  const from = weekStart(month);
  const to = addDays(weekStart(addDays(shiftMonth(month, 1), -1)), 6);
  const client = useQueryClient();
  const current = useAttendance(today);
  const history = useAttendanceHistory(from, to);
  const schedule = useStaffSchedules(from, to);
  const attendance = current.data;
  const attendanceByDay = new Map(
    history.data?.records.map((record) => [record.workDate.slice(0, 10), record]),
  );

  if (attendance) {
    attendanceByDay.set(attendance.workDate.slice(0, 10), attendance);
  }

  const days = Array.from(
    { length: (calendarDate(to).getTime() - calendarDate(from).getTime()) / dayMs + 1 },
    (_, index) => {
      const day = addDays(from, index);
      const todayCell = day === today;
      const inMonth = monthStart(day) === month;
      const entry = attendanceByDay.get(day);
      const holidays =
        history.data?.holidays.filter(({ holidayDate }) => holidayDate.slice(0, 10) === day) ?? [];
      const shifts = (schedule.data ?? [])
        .filter((shift) => shift.status !== 'CANCELLED' && shift.workDate.slice(0, 10) === day)
        .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt));
      const leave =
        history.data?.leave?.filter(
          (item) =>
            item.workDate.slice(0, 10) === day ||
            shifts.some(
              (shift) =>
                Date.parse(shift.startsAt) < Date.parse(item.endsAt) &&
                Date.parse(item.startsAt) < Date.parse(shift.endsAt),
            ),
        ) ?? [];

      return {
        day,
        todayCell,
        inMonth,
        entry,
        holidays,
        shifts,
        leave,
        showOnMobile:
          inMonth &&
          Boolean(todayCell || entry || holidays.length || shifts.length || leave.length),
      };
    },
  );
  const ActionIcon = attendance?.checkedOutAt ? Check : attendance ? LogOut : LogIn;
  const actionLabel = attendance?.checkedOutAt
    ? 'Đã chấm công'
    : attendance
      ? 'Check-out'
      : 'Check-in';
  const loading = history.isPending || schedule.isPending;
  const dataError = history.error ?? schedule.error;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 5000);

    return () => window.clearInterval(timer);
  }, []);

  const record = useMutation({
    mutationFn: (id?: string) =>
      postResourceAction<Attendance>(
        id ? '/staff/attendance/' + id + '/check-out' : '/staff/attendance/check-in',
      ),
    onSuccess: async (saved, id) => {
      setMonth(monthStart(saved.workDate));
      setNow(new Date());
      await client.invalidateQueries({ queryKey: ['staff-attendance'] });
      notify(id ? 'Đã ghi giờ ra.' : 'Đã ghi giờ vào.');
    },
    onError: async () => {
      await current.refetch();
    },
  });

  return (
    <section aria-label="Lịch chấm công" className="ikiot-report-card min-w-0 space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <button
            aria-label="Tháng trước"
            className="icon-button"
            onClick={() => setMonth(shiftMonth(month, -1))}
            type="button"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <h2
            className="rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold capitalize"
            aria-live="polite"
          >
            {calendarDate(month).toLocaleDateString('vi-VN', {
              timeZone: 'UTC',
              month: 'long',
              year: 'numeric',
            })}
          </h2>
          <button
            aria-label="Tháng sau"
            className="icon-button"
            onClick={() => setMonth(shiftMonth(month, 1))}
            type="button"
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
          <button className="btn" onClick={() => setMonth(monthStart(today))} type="button">
            Hôm nay
          </button>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          <Link className="btn" href={staffRoutes.registerSchedule + '?kind=LATE'}>
            Giải trình đi muộn
          </Link>
          <span className="text-xs text-muted tabular-nums">{staffTime(now)} · Giờ Việt Nam</span>
          <button
            className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-60"
            disabled={
              current.isPending ||
              current.isError ||
              record.isPending ||
              Boolean(attendance?.checkedOutAt)
            }
            onClick={() => record.mutate(attendance?.id)}
            type="button"
          >
            <ActionIcon aria-hidden="true" className="size-4" />
            {record.isPending ? 'Đang ghi nhận…' : actionLabel}
          </button>
        </div>
      </div>

      {attendance && !attendance.checkedOutAt && attendance.workDate.slice(0, 10) < today ? (
        <p className="text-sm text-muted">
          Đang chấm công ca qua đêm bắt đầu ngày {displayDay(attendance.workDate.slice(0, 10))}.
        </p>
      ) : null}
      {current.isError || record.isError ? (
        <div className="error-block" role="alert">
          {record.error?.message ?? current.error?.message}
          {current.isError ? (
            <button className="ml-2 underline" onClick={() => void current.refetch()} type="button">
              Thử lại
            </button>
          ) : null}
        </div>
      ) : null}

      <div aria-label="Chú thích" className="flex flex-wrap items-center gap-2 text-xs">
        <AttendancePill label="Đúng giờ" tone="onTime" />
        <AttendancePill label="Vào muộn, ra sớm hoặc thiếu giờ ra" tone="warning" />
        <AttendancePill label="Chưa có ca" tone="neutral" />
        <AttendancePill label="Ngày lễ" tone="holiday" />
      </div>

      {dataError ? (
        <div className="error-block" role="alert">
          {dataError.message}
          <button
            className="ml-2 underline"
            onClick={() => {
              void history.refetch();
              void schedule.refetch();
            }}
            type="button"
          >
            Thử lại
          </button>
        </div>
      ) : loading ? (
        <p className="p-4 text-sm text-muted" role="status">
          Đang tải lịch chấm công…
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-7">
          {weekdays.map((weekday) => (
            <div
              className="hidden bg-surface-hover py-2.5 text-center text-xs font-semibold text-muted lg:block"
              key={weekday}
            >
              {weekday}
            </div>
          ))}
          {days.map(({ day, todayCell, inMonth, entry, holidays, shifts, leave, showOnMobile }) => {
            const active = Boolean(entry && !entry.checkedOutAt && attendance?.id === entry.id);
            const visibility = showOnMobile ? 'block' : 'hidden lg:block';
            const background = todayCell || !inMonth ? 'bg-surface-hover' : 'bg-surface';

            return (
              <section
                aria-label={displayDay(day, 'long')}
                className={'min-w-0 space-y-2 p-2.5 lg:min-h-26 ' + visibility + ' ' + background}
                key={day}
              >
                <h3
                  className={inMonth ? 'text-xs font-semibold' : 'text-xs font-semibold text-muted'}
                >
                  <time
                    aria-current={todayCell ? 'date' : undefined}
                    className={
                      'inline-flex min-h-6 min-w-6 items-center justify-center ' +
                      (todayCell
                        ? 'rounded-full bg-primary px-2 lg:px-1 text-primary-foreground'
                        : '')
                    }
                    dateTime={day}
                  >
                    <span className="lg:hidden">{displayDay(day, 'short')}</span>
                    <span className="hidden lg:inline">{Number(day.slice(-2))}</span>
                  </time>
                </h3>
                {holidays.map(({ id, name }) => (
                  <AttendancePill key={id} label={name} tone="holiday" />
                ))}
                {leave.map(({ id, status }) => (
                  <AttendancePill
                    key={id}
                    label={'Xin nghỉ · ' + statusLabels[status]}
                    tone={status === 'APPROVED' ? 'onTime' : 'neutral'}
                  />
                ))}
                {shifts.map((shift) => (
                  <p className="text-xs text-muted tabular-nums" key={shift.id}>
                    {staffTime(shift.startsAt)}–{staffTime(shift.endsAt)}
                  </p>
                ))}
                {entry ? (
                  <DayAttendance
                    active={active}
                    attendance={entry}
                    leave={leave}
                    missingCheckout={day < today && !active && current.isSuccess}
                    now={now}
                    shifts={shifts}
                  />
                ) : todayCell ? (
                  <p className="text-xs text-muted">Chưa chấm công</p>
                ) : null}
              </section>
            );
          })}
          {!days.some(({ showOnMobile }) => showOnMobile) ? (
            <p className="bg-surface p-4 text-sm text-muted lg:hidden">
              Tháng này chưa có dữ liệu chấm công.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
