'use client';

import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { staffRoutes } from '@/lib/routes';

import { StaffCard, secondaryAction } from '../../staff-ui';
import {
  addDays,
  displayDay,
  scheduleStatus,
  staffDate,
  staffTime,
  useStaffSchedules,
  weekStart,
} from '../../staff-workspace';

export default function StaffMySchedulePage() {
  const [start, setStart] = useState(() => weekStart(staffDate()));
  const end = addDays(start, 6);
  const today = staffDate();
  const schedules = useStaffSchedules(start, end);
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));

  return (
    <div className="max-w-5xl">
      <StaffCard title="Lịch làm theo tuần">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              aria-label="Tuần trước"
              className={secondaryAction}
              onClick={() => setStart(addDays(start, -7))}
              type="button"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <p className="px-1 text-sm font-semibold tabular-nums" aria-live="polite">
              {displayDay(start)} – {displayDay(end)}
            </p>
            <button
              aria-label="Tuần sau"
              className={secondaryAction}
              onClick={() => setStart(addDays(start, 7))}
              type="button"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
            <button
              className={secondaryAction}
              onClick={() => setStart(weekStart(staffDate()))}
              type="button"
            >
              Tuần này
            </button>
          </div>
          <Link className={secondaryAction} href={staffRoutes.registerSchedule}>
            <CalendarPlus className="size-4" aria-hidden="true" />
            Đăng ký ca
          </Link>
        </div>
        {schedules.isPending ? (
          <p className="rounded-xl bg-surface-hover p-4 text-sm text-muted" role="status">
            Đang tải lịch làm…
          </p>
        ) : schedules.isError ? (
          <div className="error-block" role="alert">
            Không tải được lịch làm.
            <button
              className="ml-2 font-semibold underline"
              onClick={() => void schedules.refetch()}
              type="button"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border">
            {days.map((day) => {
              const shifts = schedules.data.filter((shift) => shift.workDate.slice(0, 10) === day);

              return (
                <div className="grid gap-2 p-3 sm:grid-cols-[11rem_1fr] sm:gap-4" key={day}>
                  <h3 className="text-sm font-semibold">
                    <time dateTime={day}>{displayDay(day, 'long')}</time>
                    {day === today ? (
                      <span className="mt-1 block text-xs font-medium text-primary">Hôm nay</span>
                    ) : null}
                  </h3>
                  {shifts.length ? (
                    <ul className="space-y-2">
                      {shifts.map((shift) => (
                        <li
                          className="rounded-lg bg-surface-hover px-3 py-2 text-sm"
                          key={shift.id}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="tabular-nums">
                              {staffTime(shift.startsAt)} – {staffTime(shift.endsAt)}
                            </strong>
                            <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                              {scheduleStatus[shift.status]}
                            </span>
                          </div>
                          {shift.note ? (
                            <p className="mt-1 break-words text-xs text-muted">{shift.note}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Không có ca làm</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </StaffCard>
    </div>
  );
}
