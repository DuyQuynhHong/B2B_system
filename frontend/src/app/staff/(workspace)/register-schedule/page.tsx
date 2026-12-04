'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { notify } from '@/components/ui/action-feedback';
import { createResource, deleteResource } from '@/features/workspace/retail.api';
import {
  kindLabels,
  workRequestStatus,
  workWindowLabel,
  workWindowOrderError,
  workforce,
  useOwnWorkWeek,
  useRefreshWorkforce,
  type Shift,
  type WorkKind,
} from '@/features/workspace/workforce-api';

import { StaffCard, StaffRequestPager, fieldClass, secondaryAction } from '../../staff-ui';
import {
  addDays,
  displayDay,
  requestStatus,
  staffDate,
  staffRequestsKey,
  staffRequestsResource,
  useStaffRequests,
  weekStart,
} from '../../staff-workspace';

type RequestKind = Exclude<WorkKind, 'AVAILABILITY'>;
const kinds: RequestKind[] = ['LEAVE', 'LATE', 'SWAP'];
const hints: Record<RequestKind, string> = {
  LEAVE: 'Gửi đơn cho quản lý địa điểm. Nếu cần nghỉ ngay, hãy gọi quản lý ca.',
  LATE: 'Chọn ngày đã check-in muộn và ghi lý do để quản lý xem xét.',
  SWAP: 'Thống nhất với đồng nghiệp rồi chọn hai ca sắp tới trong tuần để gửi duyệt.',
};

function shiftLabel(shift: Shift) {
  return (
    shift.users.fullName +
    ' · ' +
    displayDay(shift.workDate.slice(0, 10)) +
    ' · ' +
    workWindowLabel(shift.startsAt, shift.endsAt)
  );
}

function WorkRequestContent() {
  const selectedKind = useSearchParams().get('kind');
  const initialKind = kinds.find((kind) => kind === selectedKind) ?? 'LEAVE';

  return <WorkRequestForm key={initialKind} initialKind={initialKind} />;
}

export default function StaffWorkRequestsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải yêu cầu…</p>}>
      <WorkRequestContent />
    </Suspense>
  );
}

function WorkRequestForm({ initialKind }: { initialKind: RequestKind }) {
  const [kind, setKind] = useState(initialKind);
  const [week, setWeek] = useState(() => weekStart(staffDate()));
  const [day, setDay] = useState(() => staffDate());
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  const [fullDay, setFullDay] = useState(true);
  const needsLeaveHours = kind === 'LEAVE' && !fullDay;
  const leaveTimeError = needsLeaveHours
    ? start && end
      ? workWindowOrderError(start, end)
      : 'Nhập cả giờ bắt đầu và giờ kết thúc.'
    : null;
  const [reason, setReason] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [otherScheduleId, setOtherScheduleId] = useState('');
  const data = useOwnWorkWeek(week);
  const requests = data.data?.requests.filter(({ kind }) => kind !== 'AVAILABILITY');
  const refresh = useRefreshWorkforce();
  const shifts = data.data?.shifts.filter((shift) => Date.parse(shift.startsAt) > Date.now()) ?? [];
  const swapOptions = data.data?.swapOptions ?? [];
  const selected = shifts.find((shift) => shift.id === scheduleId);
  const requestPath = workforce + '/requests';
  const request = useMutation({
    mutationFn: () =>
      createResource(requestPath, {
        kind,
        workDate: kind === 'SWAP' ? selected?.workDate.slice(0, 10) : day,
        ...(needsLeaveHours ? { startTime: start, endTime: end } : {}),
        reason: reason.trim() || undefined,
        ...(kind === 'SWAP' ? { scheduleId, otherScheduleId } : {}),
      }),
    onSuccess: async () => {
      setReason('');
      notify('Đã gửi yêu cầu.');
      await refresh();
    },
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => deleteResource(requestPath, id),
    onSuccess: async () => {
      notify('Đã rút yêu cầu.');
      await refresh();
    },
    onError: (error) => notify(error.message, 'error'),
  });

  function changeWeek(amount: number) {
    const next = addDays(week, amount * 7);

    setWeek(next);
    setDay(next);
    setScheduleId('');
    setOtherScheduleId('');
    request.reset();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!leaveTimeError) {
      request.mutate();
    }
  }

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <StaffCard title="Gửi yêu cầu">
        <div aria-label="Loại yêu cầu" className="mb-4 flex flex-wrap gap-2" role="group">
          {kinds.map((value) => (
            <button
              aria-pressed={value === kind}
              className={value === kind ? 'btn btn-primary' : 'btn'}
              key={value}
              onClick={() => {
                setKind(value);
                request.reset();
              }}
              type="button"
            >
              {kindLabels[value]}
            </button>
          ))}
        </div>
        <p className="mb-4 text-sm text-muted">{hints[kind]}</p>
        <form className="space-y-4" onSubmit={submit}>
          {kind === 'SWAP' ? (
            <div className="grid gap-4">
              <label className="field">
                <span>
                  Ca của bạn
                  <RequiredMark />
                </span>
                <select
                  className={fieldClass}
                  value={scheduleId}
                  onChange={(event) => setScheduleId(event.target.value)}
                  required
                >
                  <option value="">Chọn ca sắp tới</option>
                  {shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shiftLabel(shift)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>
                  Ca của đồng nghiệp
                  <RequiredMark />
                </span>
                <select
                  className={fieldClass}
                  value={otherScheduleId}
                  onChange={(event) => setOtherScheduleId(event.target.value)}
                  required
                >
                  <option value="">Chọn ca cùng tuần</option>
                  {swapOptions.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shiftLabel(shift)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <label className="field">
              <span>
                Ngày
                <RequiredMark />
              </span>
              <input
                className={fieldClass}
                onChange={(event) => {
                  const value = event.target.value;

                  setDay(value);

                  if (value) {
                    setWeek(weekStart(value));
                  }
                }}
                required
                type="date"
                value={day}
              />
            </label>
          )}
          {kind === 'LEAVE' ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                checked={fullDay}
                onChange={(event) => setFullDay(event.target.checked)}
                type="checkbox"
              />
              Nghỉ cả ngày
            </label>
          ) : null}
          {needsLeaveHours ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="field">
                <span>
                  Từ giờ
                  <RequiredMark />
                </span>
                <input
                  className={fieldClass}
                  onChange={(event) => setStart(event.target.value)}
                  required
                  type="time"
                  value={start}
                />
              </label>
              <label className="field">
                <span>
                  Đến giờ
                  <RequiredMark />
                </span>
                <input
                  aria-invalid={Boolean(leaveTimeError)}
                  className={fieldClass}
                  onChange={(event) => setEnd(event.target.value)}
                  required
                  type="time"
                  value={end}
                />
              </label>
            </div>
          ) : null}
          <label className="field">
            <span>
              Lý do
              {kind === 'LATE' ? <RequiredMark /> : null}
            </span>
            <textarea
              className={fieldClass}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              required={kind === 'LATE'}
              rows={3}
              value={reason}
            />
          </label>
          {leaveTimeError || request.error ? (
            <p className="error-block" role="alert">
              {leaveTimeError ?? request.error?.message}
            </p>
          ) : null}
          <button
            className="btn btn-primary"
            disabled={
              request.isPending ||
              Boolean(leaveTimeError) ||
              (kind === 'SWAP' && (!selected || !otherScheduleId)) ||
              !data.isSuccess
            }
            type="submit"
          >
            <CalendarPlus aria-hidden="true" className="size-4" />
            {request.isPending ? 'Đang gửi…' : 'Gửi yêu cầu'}
          </button>
        </form>
      </StaffCard>
      <StaffCard title="Yêu cầu của tôi">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            aria-label="Tuần trước"
            className={secondaryAction}
            onClick={() => changeWeek(-1)}
            type="button"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm font-semibold">
            {displayDay(week)} – {displayDay(addDays(week, 6))}
          </span>
          <button
            aria-label="Tuần sau"
            className={secondaryAction}
            onClick={() => changeWeek(1)}
            type="button"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        {data.isError ? (
          <p className="error-block" role="alert">
            {data.error.message}
          </p>
        ) : null}
        {data.isPending ? (
          <p role="status" className="text-sm text-muted">
            Đang tải yêu cầu…
          </p>
        ) : null}
        {requests?.length === 0 ? (
          <p className="text-sm text-muted">Tuần này chưa có yêu cầu.</p>
        ) : null}
        <ul className="divide-y divide-border">
          {requests?.map((item) => (
            <li className="space-y-1.5 py-3" key={item.id}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <strong>{kindLabels[item.kind]}</strong>
                <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                  {workRequestStatus(item)}
                </span>
              </div>
              <p className="text-sm text-muted">
                {displayDay(item.workDate.slice(0, 10))} ·{' '}
                {workWindowLabel(item.startsAt, item.endsAt)}
              </p>
              {item.reason ? <p className="text-sm wrap-anywhere">{item.reason}</p> : null}
              {item.reviewNote ? (
                <p className="text-sm wrap-anywhere text-muted">
                  Phản hồi của quản lý — {item.reviewNote}
                </p>
              ) : null}
              {item.status === 'PENDING' ? (
                <button
                  className="btn"
                  disabled={withdraw.isPending}
                  onClick={() => withdraw.mutate(item.id)}
                  type="button"
                >
                  Rút yêu cầu
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        <PreviousScheduleRequests />
      </StaffCard>
    </div>
  );
}

function PreviousScheduleRequests() {
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const list = useStaffRequests(page);
  const withdraw = useMutation({
    mutationFn: (id: string) => deleteResource(staffRequestsResource, id),
    onSuccess: async () => {
      notify('Đã rút đăng ký ca.');
      await client.invalidateQueries({ queryKey: staffRequestsKey });
    },
    onError: (error) => notify(error.message, 'error'),
  });

  if (!list.data?.meta.total) {
    return null;
  }

  return (
    <details className="mt-4 rounded-xl border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold">Đăng ký ca trước đây</summary>
      <ul className="mt-2 divide-y divide-border">
        {list.data.data.map((item) => (
          <li className="space-y-1 py-2 text-sm" key={item.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <span>
                {displayDay(item.workDate.slice(0, 10))} ·{' '}
                {workWindowLabel(item.startsAt, item.endsAt)}
              </span>
              <span className="text-muted">{requestStatus[item.status]}</span>
            </div>
            {item.note ? <p className="wrap-anywhere text-muted">{item.note}</p> : null}
            {item.status === 'PENDING' ? (
              <button
                className="btn"
                disabled={withdraw.isPending}
                onClick={() => withdraw.mutate(item.id)}
                type="button"
              >
                Rút đăng ký cũ
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <StaffRequestPager onPage={setPage} page={page} pages={list.data.meta.totalPages} />
    </details>
  );
}
