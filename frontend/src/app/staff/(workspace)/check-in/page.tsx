'use client';

import { CalendarDays, Clock3, LogIn, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { notify } from '@/components/ui/action-feedback';
import { Button } from '@/components/ui/button';
import { staffRoutes } from '@/lib/routes';

import { StaffCard, secondaryAction } from '../../staff-ui';
import {
  displayDay,
  staffDate,
  staffTime,
  useStaffAccount,
  useStaffLocal,
  useStaffSchedules,
} from '../../staff-workspace';

export default function StaffCheckInPage() {
  const [now, setNow] = useState(() => new Date());
  const today = staffDate(now);
  const account = useStaffAccount();
  const attendanceKey = `${account}:${today}`;
  const attendance = useStaffLocal((state) => state.attendance[attendanceKey]);
  const recordAttendance = useStaffLocal((state) => state.recordAttendance);
  const schedule = useStaffSchedules(today, today);
  const shifts = schedule.data?.filter((shift) => shift.status !== 'CANCELLED') ?? [];
  const ActionIcon = attendance ? LogOut : LogIn;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);

    return () => window.clearInterval(timer);
  }, []);

  function record() {
    const timestamp = new Date();

    if (staffDate(timestamp) !== today) {
      setNow(timestamp);

      return;
    }

    recordAttendance(attendanceKey, timestamp.toISOString());
    notify(attendance ? 'Đã lưu giờ ra trên thiết bị.' : 'Đã lưu giờ vào trên thiết bị.');
  }

  return (
    <div className="grid max-w-5xl gap-4 md:grid-cols-[1.25fr_1fr]">
      <StaffCard title="Chấm công hôm nay">
        <div className="flex items-center gap-4 rounded-xl bg-surface-hover p-4">
          <Clock3
            className="size-10 shrink-0 rounded-xl bg-primary/10 p-2 text-primary"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm text-muted">{displayDay(today, 'long')}</p>
            <p className="text-4xl font-semibold tracking-tight tabular-nums">{staffTime(now)}</p>
          </div>
        </div>
        <dl className="my-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border p-3">
            <dt className="text-sm text-muted">Giờ vào</dt>
            <dd className="mt-1 text-lg font-semibold">
              {attendance ? staffTime(attendance.checkedInAt) : '—'}
            </dd>
          </div>
          <div className="rounded-xl border border-border p-3">
            <dt className="text-sm text-muted">Giờ ra</dt>
            <dd className="mt-1 text-lg font-semibold">
              {attendance?.checkedOutAt ? staffTime(attendance.checkedOutAt) : '—'}
            </dd>
          </div>
        </dl>
        {attendance?.checkedOutAt ? (
          <p className="rounded-xl bg-surface-hover px-4 py-3 text-sm font-semibold" role="status">
            Đã ghi đủ giờ vào và giờ ra hôm nay.
          </p>
        ) : (
          <Button className="gap-2" onClick={record}>
            <ActionIcon className="size-4" aria-hidden="true" />
            {attendance ? 'Ghi giờ ra' : 'Ghi giờ vào'}
          </Button>
        )}
        <p className="mt-3 text-xs text-muted">
          Giờ chấm công chỉ lưu trên thiết bị này. Múi giờ Việt Nam (UTC+7).
        </p>
      </StaffCard>
      <StaffCard title="Ca làm hôm nay">
        {schedule.isPending ? (
          <p className="text-sm text-muted" role="status">
            Đang tải ca làm…
          </p>
        ) : schedule.isError ? (
          <div className="error-block" role="alert">
            Không tải được ca làm.
            <button
              className="ml-2 font-semibold underline"
              onClick={() => void schedule.refetch()}
              type="button"
            >
              Thử lại
            </button>
          </div>
        ) : shifts.length ? (
          <ul className="space-y-2">
            {shifts.map((shift) => (
              <li className="rounded-xl border border-border p-3 text-sm" key={shift.id}>
                <strong>
                  {staffTime(shift.startsAt)} – {staffTime(shift.endsAt)}
                </strong>
                {shift.note ? <p className="mt-1 break-words text-muted">{shift.note}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface-hover p-4 text-sm text-muted">
            Hôm nay chưa có ca làm được phân công.
          </p>
        )}
        <Link className={`mt-4 ${secondaryAction}`} href={staffRoutes.mySchedule}>
          <CalendarDays className="size-4" aria-hidden="true" />
          Xem lịch của tôi
        </Link>
      </StaffCard>
    </div>
  );
}
