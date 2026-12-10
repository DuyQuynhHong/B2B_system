'use client';

import { useMutation } from '@tanstack/react-query';
import {
  CalendarDays,
  CalendarX2,
  Clock,
  Pencil,
  Phone,
  Repeat,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { displayDay, staffDate, staffTime } from '@/app/staff/staff-workspace';
import { notify } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { RequiredMark } from '@/components/ui/required-mark';
import { deleteResource, postResourceAction } from '@/features/workspace/retail.api';
import { shiftAttendanceReason, shiftStatus } from '@/features/workspace/shift-attendance';
import {
  displayMinutes,
  useRefreshWorkforce,
  workforce,
  type ScheduleAssignment,
} from '@/features/workspace/workforce-api';
import {
  assignmentWeekdays,
  ScheduleAssignmentForm,
  useCanAssignShifts,
} from '../workforce/weekly-assignment';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

function displayTimestamp(value: string) {
  return value ? staffTime(value) + ' ' + displayDay(staffDate(new Date(value))) : '—';
}

function recurrenceLabel(schedule: ScheduleAssignment) {
  const days = schedule.seriesWeekdays.map((day) => assignmentWeekdays[day]).join(', ');

  return days + ' · ' + displayDay(schedule.seriesStart) + ' → ' + displayDay(schedule.seriesEnd);
}

export function ScheduleDrawer({
  day,
  rows,
  scheduleId,
  holiday,
  onSelect,
  onClose,
  onAssigned,
}: {
  day: string;
  rows: ScheduleAssignment[];
  scheduleId: string | null;
  holiday?: string;
  onSelect: (id: string | null) => void;
  onClose: () => void;
  onAssigned: (day: string) => void;
}) {
  const schedule = rows.find(({ id }) => id === scheduleId);
  const canAssign = useCanAssignShifts();
  const [action, setAction] = useState<'edit' | 'delete' | 'stop' | null>(null);
  const locationId = schedule?.branchId ?? schedule?.warehouseId;
  const editable = Boolean(canAssign && locationId && schedule?.status === 'SCHEDULED');
  const repeated = Boolean(schedule?.seriesId && schedule?.seriesStart && schedule?.seriesEnd);
  const attendance = schedule?.attendance;
  const status = attendance && shiftStatus[attendance.status];
  const attendanceNote =
    attendance &&
    [
      shiftAttendanceReason(attendance),
      attendance.missingMinutes > 0 && `Thiếu ${displayMinutes(attendance.missingMinutes)}`,
    ]
      .filter(Boolean)
      .join(' · ');

  return createPortal(
    <>
      <Modal
        onBack={schedule ? () => onSelect(null) : undefined}
        onClose={onClose}
        open
        placement="right"
        title={schedule ? 'Danh sách ngày' : 'Lịch làm ngày ' + displayDay(day)}
      >
        {schedule && status ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="flex items-start gap-3 border-b bg-primary/5 px-5 py-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/10 font-semibold">
                  {initials(schedule.employee)}
                </span>
                <div className="min-w-0 space-y-1">
                  <h3 className="break-words text-lg font-semibold">{schedule.employee}</h3>
                  <p className="break-words text-sm text-muted">
                    {schedule.shiftName} · {schedule.hours}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1 text-xs">
                    <span
                      className={`rounded-full border px-2 py-0.5 font-medium ${status.className}`}
                    >
                      {status.label}
                    </span>
                    {repeated ? (
                      <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium">
                        <Repeat aria-hidden="true" className="size-3" /> Lặp lại
                      </span>
                    ) : null}
                  </div>
                  {attendanceNote ? <p className="text-xs text-muted">{attendanceNote}</p> : null}
                </div>
              </div>

              <div className="space-y-4 p-5">
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div className="flex gap-2">
                    <CalendarDays
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted"
                    />
                    <div>
                      <dt className="text-xs text-muted">Ngày làm</dt>
                      <dd className="font-medium">{displayDay(day)}</dd>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" />
                    <div>
                      <dt className="text-xs text-muted">Khung giờ ca</dt>
                      <dd className="font-medium">{schedule.hours}</dd>
                    </div>
                  </div>
                  <div className="flex min-w-0 gap-2">
                    <CalendarDays
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted"
                    />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted">Loại ngày</dt>
                      <dd className="break-words font-medium">{holiday ?? 'Ngày thường'}</dd>
                    </div>
                  </div>
                  <div className="flex min-w-0 gap-2">
                    <Phone aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted">Liên hệ</dt>
                      <dd className="break-words font-medium">{schedule.phone || '—'}</dd>
                    </div>
                  </div>
                </dl>

                <section className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <UserRound aria-hidden="true" className="size-4 text-primary" /> Nhân viên trong
                    ca
                  </h3>
                  <div className="space-y-3 rounded-2xl border bg-surface-hover/30 p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-hover text-xs font-semibold">
                        {initials(schedule.employee)}
                      </span>
                      <div className="min-w-0 break-words text-sm">
                        <p className="font-semibold">{schedule.employee}</p>
                        {schedule.phone ? (
                          <p className="text-xs text-muted">{schedule.phone}</p>
                        ) : null}
                      </div>
                    </div>
                    {repeated ? (
                      <div className="space-y-1 rounded-xl border bg-surface p-3 text-xs">
                        <p className="flex items-start gap-2">
                          <Repeat aria-hidden="true" className="size-4 shrink-0 text-primary" />
                          <span>
                            <span className="text-muted">Lặp lại · </span>
                            <strong>{recurrenceLabel(schedule)}</strong>
                          </span>
                        </p>
                        {editable ? (
                          <button
                            className="inline-flex items-center gap-2 rounded px-2 py-1.5 font-semibold text-red-700 hover:bg-red-500/10 dark:text-red-400"
                            onClick={() => setAction('stop')}
                            type="button"
                          >
                            <CalendarX2 aria-hidden="true" className="size-4" /> Dừng lặp
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </section>

                <section className="rounded-2xl border bg-surface-hover/30 p-4">
                  <h3 className="text-xs font-medium uppercase text-muted">Thông tin hệ thống</h3>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted">Ngày tạo</dt>
                      <dd className="font-medium">{displayTimestamp(schedule.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Cập nhật</dt>
                      <dd className="font-medium">{displayTimestamp(schedule.updatedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Mã lịch</dt>
                      <dd className="font-mono font-medium" title={schedule.id}>
                        #{schedule.id.slice(-6).toUpperCase()}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
            {editable ? (
              <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t px-5 py-4">
                <button className="btn" onClick={() => setAction('edit')} type="button">
                  <Pencil aria-hidden="true" className="size-4" /> Sửa ca
                </button>
                <button
                  className="btn btn-danger"
                  onClick={() => setAction('delete')}
                  type="button"
                >
                  <Trash2 aria-hidden="true" className="size-4" /> Xóa ca làm
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-5">
            {holiday ? <p className="mb-4 text-sm text-muted">{holiday}</p> : null}
            {rows.length ? (
              rows.map((row) => (
                <button
                  className="flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left hover:bg-item-hover"
                  key={row.id}
                  onClick={() => onSelect(row.id)}
                  type="button"
                >
                  <span className="min-w-0 break-words">
                    <span className="block text-sm font-semibold">{row.employee}</span>
                    <span className="block text-xs text-muted">
                      {row.shiftName} · {row.hours}
                    </span>
                  </span>
                  {row.seriesId ? (
                    <Repeat aria-label="Lặp lại" className="size-4 shrink-0 text-primary" />
                  ) : null}
                </button>
              ))
            ) : (
              <p className="text-sm text-muted">Không có ca làm trong ngày này.</p>
            )}
          </div>
        )}
      </Modal>

      {schedule && locationId && action === 'edit' ? (
        <ScheduleAssignmentForm
          location={{ kind: schedule.branchId ? 'branches' : 'warehouses', locationId }}
          onAssigned={onAssigned}
          onClose={() => setAction(null)}
          schedule={schedule}
        />
      ) : null}
      {schedule && (action === 'delete' || action === 'stop') ? (
        <ConfirmScheduleAction
          schedule={schedule}
          stop={action === 'stop'}
          onClose={() => setAction(null)}
          onSuccess={() => {
            setAction(null);
            onSelect(null);
          }}
        />
      ) : null}
    </>,
    document.body,
  );
}

function ConfirmScheduleAction({
  onClose,
  onSuccess,
  schedule,
  stop,
}: {
  onClose: () => void;
  onSuccess: () => void;
  schedule: ScheduleAssignment;
  stop: boolean;
}) {
  const [from, setFrom] = useState(schedule.workDate);
  const refresh = useRefreshWorkforce();
  const valid =
    !stop || (Boolean(from) && from >= schedule.seriesStart && from <= schedule.seriesEnd);
  const mutation = useMutation({
    mutationFn: async () => {
      if (stop) {
        return postResourceAction<{ removed: number }>(
          '/' + workforce + '/assignments/' + schedule.id + '/stop',
          { from },
        );
      }

      await deleteResource(workforce + '/assignments', schedule.id);

      return null;
    },
    onSuccess: async (result) => {
      notify(result ? `Đã dừng lịch lặp và gỡ ${result.removed} ca.` : 'Đã xóa ca làm việc.');
      onSuccess();
      await refresh();
    },
  });
  const description = stop
    ? `Lịch của ${schedule.employee} (${recurrenceLabel(schedule)}). Các ca đã phân trong chuỗi sẽ được gỡ từ ngày đã chọn. Ca trước ngày đó và ca xếp tay được giữ lại.`
    : `Xóa ca làm của ${schedule.employee} ngày ${displayDay(schedule.workDate)}? Thao tác chỉ áp dụng cho ca này.`;

  return (
    <Modal
      className="sm:max-w-md"
      closeDisabled={mutation.isPending}
      description={description}
      onClose={onClose}
      open
      role="alertdialog"
      title={stop ? 'Dừng lịch lặp lại' : 'Xóa lịch làm'}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();

          if (valid && !mutation.isPending) {
            mutation.mutate();
          }
        }}
      >
        {stop ? (
          <label className="block space-y-2 text-sm font-semibold">
            <span>
              Dừng từ ngày <RequiredMark />
            </span>
            <input
              className="input w-full"
              disabled={mutation.isPending}
              max={schedule.seriesEnd}
              min={schedule.seriesStart}
              onChange={(event) => setFrom(event.target.value)}
              required
              type="date"
              value={from}
            />
          </label>
        ) : null}
        {mutation.error ? (
          <p className="error-block" role="alert">
            {mutation.error.message}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            className="btn"
            data-modal-autofocus
            disabled={mutation.isPending}
            onClick={onClose}
            type="button"
          >
            Hủy
          </button>
          <button className="btn btn-danger" disabled={!valid || mutation.isPending} type="submit">
            {stop ? (
              <CalendarX2 aria-hidden="true" className="size-4" />
            ) : (
              <Trash2 aria-hidden="true" className="size-4" />
            )}
            {mutation.isPending ? 'Đang xử lý…' : stop ? 'Dừng lịch lặp' : 'Xóa'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
