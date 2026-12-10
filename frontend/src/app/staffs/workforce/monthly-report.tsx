'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { displayDay, staffTime } from '@/app/staff/staff-workspace';
import { shiftAttendanceReason, shiftStatus } from '@/features/workspace/shift-attendance';
import {
  displayMinutes,
  workWindowLabel,
  type MonthlyEmployee,
  type ReportDay,
} from '@/features/workspace/workforce-api';

function punch(value: string | null) {
  return value ? staffTime(value) : '—';
}

function ReportRow({ row }: { row: ReportDay }) {
  return (
    <tr>
      <td className="whitespace-nowrap">
        {displayDay(row.day)}
        {row.shifts.length ? (
          <ul className="mt-1 space-y-1 text-xs text-muted">
            {row.shifts.map((shift) => {
              const { attendance } = shift;
              const status = shiftStatus[attendance.status];
              const reason = shiftAttendanceReason(attendance);

              return (
                <li className="flex flex-wrap items-center gap-x-2 gap-y-1" key={shift.id}>
                  {workWindowLabel(shift.startsAt, shift.endsAt)}
                  <span className={`rounded border px-1.5 ${status.className}`}>
                    {status.label}
                  </span>
                  {attendance.missingMinutes > 0 ? (
                    <span>Thiếu {displayMinutes(attendance.missingMinutes)}</span>
                  ) : null}
                  {reason ? <span>{reason}</span> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </td>
      <td className="whitespace-nowrap">
        {punch(row.checkedInAt)}
        {row.hours.late ? <p className="text-xs text-warning">Muộn</p> : null}
      </td>
      <td className="whitespace-nowrap">
        {punch(row.checkedOutAt)}
        {row.hours.missingCheckout ? <p className="text-xs text-error-text">Thiếu giờ ra</p> : null}
        {row.hours.earlyCheckout ? <p className="text-xs text-warning">Sớm</p> : null}
      </td>
      <td className="whitespace-nowrap">{displayMinutes(row.hours.workedMinutes)}</td>
      <td className="whitespace-nowrap">{displayMinutes(row.hours.missingMinutes)}</td>
    </tr>
  );
}

export function MonthlyReport({ employees }: { employees: MonthlyEmployee[] }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const matches = employees.filter(({ fullName }) =>
    fullName.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')),
  );
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = matches.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Tổng hợp chấm công tháng</h2>
          <p className="mt-1 text-sm text-muted">
            Giờ làm được cộng từ các lượt có đủ giờ vào và giờ ra.
          </p>
        </div>
        <input
          aria-label="Tìm nhân viên"
          className="input w-full sm:w-60"
          placeholder="Tìm nhân viên"
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>
      {!matches.length ? <p className="text-sm text-muted">Không có nhân viên phù hợp.</p> : null}
      {rows.map((employee) => (
        <details className="rounded-xl border border-border" key={employee.id}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold wrap-anywhere">{employee.fullName}</h3>
              <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                <span>
                  Làm <strong>{displayMinutes(employee.totals.workedMinutes)}</strong>
                </span>
                <span>
                  Thiếu giờ <strong>{displayMinutes(employee.totals.missingMinutes)}</strong>
                </span>
                <span>
                  Đi muộn{' '}
                  <strong>{employee.days.filter(({ hours }) => hours.late).length} ngày</strong>
                </span>
              </div>
            </div>
            <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
          </summary>
          {employee.days.length ? (
            <div className="max-w-full overflow-x-auto border-t border-border">
              <table className="ikiot-report-table min-w-max">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Check-in</th>
                    <th>Check-out</th>
                    <th>Đã làm</th>
                    <th>Thiếu giờ</th>
                  </tr>
                </thead>
                <tbody>
                  {employee.days.map((day) => (
                    <ReportRow key={day.day} row={day} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="border-t border-border p-4 text-sm text-muted">
              Tháng này chưa có ca hoặc lượt chấm công.
            </p>
          )}
        </details>
      ))}
      <PaginationFooter
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        page={currentPage}
        pageSize={pageSize}
        setPage={setPage}
        showRange
        total={matches.length}
        totalLabel="nhân viên"
        totalPages={totalPages}
      />
    </section>
  );
}
