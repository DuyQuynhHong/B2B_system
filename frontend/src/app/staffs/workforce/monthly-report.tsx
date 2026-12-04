'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { displayDay, staffTime } from '@/app/staff/staff-workspace';
import {
  displayMinutes,
  kindLabels,
  workRequestStatus,
  type MonthlyEmployee,
  type ReportDay,
} from '@/features/workspace/workforce-api';

function punch(value: string | null) {
  return value ? staffTime(value) : '—';
}

function ReportRow({ row }: { row: ReportDay }) {
  const needsLateReason = row.hours.late && !row.requests.some(({ kind }) => kind === 'LATE');

  return (
    <tr>
      <td className="whitespace-nowrap">{displayDay(row.day)}</td>
      <td className="whitespace-nowrap">
        {punch(row.checkedInAt)}
        {row.hours.late ? (
          <p className="text-xs text-orange-700 dark:text-orange-300">Muộn</p>
        ) : null}
      </td>
      <td className="whitespace-nowrap">
        {punch(row.checkedOutAt)}
        {row.hours.missingCheckout ? (
          <p className="text-xs text-orange-700 dark:text-orange-300">Thiếu giờ ra</p>
        ) : null}
      </td>
      <td className="whitespace-nowrap">{displayMinutes(row.hours.workedMinutes)}</td>
      <td className="whitespace-nowrap">{displayMinutes(row.hours.excusedMinutes)}</td>
      <td className="whitespace-nowrap">{displayMinutes(row.hours.unexcusedMinutes)}</td>
      <td className="whitespace-nowrap">{displayMinutes(row.hours.pendingMinutes)}</td>
      <td className="min-w-48">
        {row.requests.length ? (
          <ul className="space-y-2">
            {row.requests.map((request) => (
              <li className="wrap-anywhere" key={request.id}>
                <strong>
                  {kindLabels[request.kind]} · {workRequestStatus(request)}
                </strong>
                <p className="text-muted">{request.reason || 'Chưa ghi lý do'}</p>
                {request.reviewNote ? (
                  <p className="text-muted">Phản hồi · {request.reviewNote}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : !needsLateReason ? (
          <span className="text-muted">{row.scheduledAbsence ? 'Chưa gửi lý do nghỉ' : '—'}</span>
        ) : null}
        {needsLateReason ? <p className="text-muted">Đi muộn · Chưa gửi lý do</p> : null}
      </td>
    </tr>
  );
}

export function MonthlyReport({ employees }: { employees: MonthlyEmployee[] }) {
  const [search, setSearch] = useState('');
  const matches = employees.filter(({ fullName }) =>
    fullName.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')),
  );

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
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {!matches.length ? <p className="text-sm text-muted">Không có nhân viên phù hợp.</p> : null}
      {matches.map((employee) => (
        <details className="rounded-xl border border-border" key={employee.id}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold wrap-anywhere">{employee.fullName}</h3>
              <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
                <span>
                  Làm <strong>{displayMinutes(employee.totals.workedMinutes)}</strong>
                </span>
                <span>
                  Nghỉ có phép <strong>{displayMinutes(employee.totals.excusedMinutes)}</strong>
                </span>
                <span>
                  Nghỉ không phép{' '}
                  <strong>{displayMinutes(employee.totals.unexcusedMinutes)}</strong>
                </span>
                <span>
                  Chờ duyệt <strong>{displayMinutes(employee.totals.pendingMinutes)}</strong>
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
                    <th>Có phép</th>
                    <th>Không phép</th>
                    <th>Chờ duyệt</th>
                    <th>Đơn và lý do</th>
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
    </section>
  );
}
