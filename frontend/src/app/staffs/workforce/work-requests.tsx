'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { displayDay, staffDate } from '@/app/staff/staff-workspace';
import { fieldClass } from '@/app/staff/staff-ui';
import { notify } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { updateResource } from '@/features/workspace/retail.api';
import {
  kindLabels,
  workRequestStatus,
  workWindowLabel,
  useRefreshWorkforce,
  workforce,
  type LocationSelection,
  type Shift,
  type Week,
  type WorkRequest,
} from '@/features/workspace/workforce-api';

function showShift(shift?: Shift) {
  return shift
    ? shift.users.fullName +
        ' · ' +
        displayDay(shift.workDate.slice(0, 10)) +
        ' · ' +
        workWindowLabel(shift.startsAt, shift.endsAt)
    : 'Ca đã thay đổi';
}

export function WorkRequests({
  data,
  location,
  managed,
}: {
  data: Week;
  location: LocationSelection;
  managed: boolean;
}) {
  const [filter, setFilter] = useState('PENDING');
  const [current, setCurrent] = useState<WorkRequest>();
  const [replacement, setReplacement] = useState('');
  const [note, setNote] = useState('');
  const refresh = useRefreshWorkforce();
  const requests = data.requests.filter(
    ({ kind, status }) => kind !== 'AVAILABILITY' && (filter === 'ALL' || status === filter),
  );
  const existingReplacement = current?.status === 'APPROVED';

  function canReplace(request: WorkRequest) {
    return (
      request.kind === 'LEAVE' &&
      !request.replacementUserId &&
      data.shifts.some(
        (shift) =>
          shift.users.id === request.userId &&
          Math.min(Date.parse(shift.endsAt), Date.parse(request.endsAt)) >
            Math.max(Date.now(), Date.parse(shift.startsAt), Date.parse(request.startsAt)),
      )
    );
  }

  const mutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      updateResource(
        workforce + '/requests/' + id,
        existingReplacement ? 'replacement' : 'review',
        {
          ...location,
          ...(existingReplacement ? {} : { status, note: note.trim() || undefined }),
          replacementUserId: replacement && status === 'APPROVED' ? replacement : undefined,
        },
      ),
    onSuccess: async (_, { status }) => {
      notify(
        existingReplacement
          ? 'Đã phân người thay.'
          : status === 'APPROVED'
            ? 'Đã duyệt yêu cầu.'
            : 'Đã từ chối yêu cầu.',
      );
      setCurrent(undefined);
      await refresh();
    },
  });

  function open(request: WorkRequest) {
    mutation.reset();
    setNote('');
    setReplacement('');
    setCurrent(request);
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Yêu cầu nghỉ, đi muộn và đổi ca</h2>
        <select
          aria-label="Trạng thái yêu cầu"
          className="input w-auto"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
          <option value="ALL">Tất cả</option>
        </select>
      </div>
      {!requests.length ? (
        <p className="text-sm text-muted">Không có yêu cầu phù hợp trong tuần này.</p>
      ) : null}
      <ul className="divide-y divide-border">
        {requests.map((request) => {
          const { id, kind, user, status } = request;
          const substitute = data.employees.find(({ id }) => id === request.replacementUserId);

          return (
            <li className="flex flex-wrap items-start justify-between gap-3 py-4" key={id}>
              <div className="min-w-0 flex-1 basis-56 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <strong className="wrap-anywhere">{user?.fullName}</strong>
                  <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                    {kind === 'LEAVE' &&
                    staffDate(new Date(request.createdAt)) === request.workDate.slice(0, 10)
                      ? 'Nghỉ đột xuất'
                      : kindLabels[kind]}
                  </span>
                  <span className="text-muted">{workRequestStatus(request)}</span>
                </div>
                <p className="text-sm text-muted">
                  {displayDay(request.workDate.slice(0, 10))} ·{' '}
                  {workWindowLabel(request.startsAt, request.endsAt)}
                </p>
                {kind === 'SWAP' ? (
                  <div className="text-sm text-muted">
                    <p>
                      {showShift(data.swapShifts.find((shift) => shift.id === request.scheduleId))}
                    </p>
                    <p>
                      Đổi với{' '}
                      {showShift(
                        data.swapShifts.find((shift) => shift.id === request.otherScheduleId),
                      )}
                    </p>
                  </div>
                ) : null}
                <p className="text-sm wrap-anywhere">{request.reason || 'Chưa ghi lý do'}</p>
                {request.reviewedBy ? (
                  <p className="text-xs text-muted">Người duyệt · {request.reviewedBy.fullName}</p>
                ) : null}
                {request.reviewNote ? (
                  <p className="text-sm text-muted wrap-anywhere">{request.reviewNote}</p>
                ) : null}
                {request.replacementUserId ? (
                  <p className="text-sm text-muted">
                    Người thay · {substitute?.fullName ?? 'Đã phân ca thay'}
                  </p>
                ) : null}
              </div>
              {managed &&
              (status === 'PENDING' || (status === 'APPROVED' && canReplace(request))) ? (
                <button className="btn" onClick={() => open(request)} type="button">
                  {status === 'PENDING' ? 'Xử lý' : 'Phân người thay'}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Modal
        onClose={() => {
          if (!mutation.isPending) {
            setCurrent(undefined);
          }
        }}
        open={Boolean(current)}
        title={existingReplacement ? 'Phân người thay' : 'Xử lý yêu cầu'}
        closeDisabled={mutation.isPending}
      >
        {current ? (
          <div className="space-y-4">
            <p className="text-sm">
              <strong>{current.user?.fullName}</strong> · {kindLabels[current.kind]}
            </p>
            {current.kind === 'SWAP' ? (
              <p className="text-sm text-muted">
                Xác nhận hai nhân viên đồng ý đổi ca trước khi duyệt.
              </p>
            ) : null}
            {canReplace(current) ? (
              <label className="field">
                <span>Nhân viên thay ca</span>
                <select
                  className={fieldClass}
                  onChange={(event) => setReplacement(event.target.value)}
                  value={replacement}
                >
                  <option value="">
                    {existingReplacement ? 'Chọn nhân viên' : 'Phân sau nếu cần'}
                  </option>
                  {data.employees
                    .filter(({ id }) => id !== current.userId)
                    .map(({ id, fullName }) => (
                      <option key={id} value={id}>
                        {fullName}
                      </option>
                    ))}
                </select>
              </label>
            ) : null}
            {!existingReplacement ? (
              <label className="field">
                <span>Ghi chú phản hồi</span>
                <textarea
                  className={fieldClass}
                  maxLength={500}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  value={note}
                />
              </label>
            ) : null}
            {mutation.error ? (
              <p className="error-block" role="alert">
                {mutation.error.message}
              </p>
            ) : null}
            <div className="modal-footer">
              {!existingReplacement ? (
                <button
                  className="btn btn-danger"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ id: current.id, status: 'REJECTED' })}
                  type="button"
                >
                  Từ chối
                </button>
              ) : null}
              <button
                className="btn btn-primary"
                disabled={mutation.isPending || (existingReplacement && !replacement)}
                onClick={() => mutation.mutate({ id: current.id, status: 'APPROVED' })}
                type="button"
              >
                {existingReplacement ? 'Xác nhận phân ca' : 'Duyệt yêu cầu'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
