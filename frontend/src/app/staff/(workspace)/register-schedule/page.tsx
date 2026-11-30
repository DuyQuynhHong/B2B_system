'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { Button } from '@/components/ui/button';
import { createResource, deleteResource, updateResource } from '@/features/workspace/retail.api';
import { staffRoutes } from '@/lib/routes';

import { StaffCard, StaffRequestPager, fieldClass, secondaryAction } from '../../staff-ui';
import {
  displayDay,
  staffDate,
  staffTime,
  requestStatus,
  staffRequestsKey,
  staffRequestsResource,
  useStaffRequests,
} from '../../staff-workspace';

const emptyForm = { date: '', startsAt: '', endsAt: '', note: '' };

export default function StaffRegisterSchedulePage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const requests = useStaffRequests(page);
  const refresh = () => client.invalidateQueries({ queryKey: staffRequestsKey });
  const confirm = useActionConfirmation();
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState('');

  function reset() {
    setForm(emptyForm);
    setEditingId(undefined);
    setError('');
  }

  const save = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id?: string;
      payload: { workDate: string; startTime: string; endTime: string; note: string };
    }) =>
      id
        ? updateResource(staffRequestsResource, id, payload)
        : createResource(staffRequestsResource, payload),
    onSuccess: async (_, { id }) => {
      reset();
      setPage(1);
      await refresh();
      notify(id ? 'Đã cập nhật yêu cầu đăng ký ca.' : 'Đã gửi yêu cầu đăng ký ca.');
    },
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => deleteResource(staffRequestsResource, id),
    onSuccess: async (_, id) => {
      if (editingId === id) {
        reset();
      }

      await refresh();
      notify('Đã rút yêu cầu đăng ký ca.');
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.date < staffDate() || form.endsAt <= form.startsAt) {
      setError('Chọn ngày từ hôm nay và giờ kết thúc sau giờ bắt đầu.');

      return;
    }

    setError('');
    save.mutate({
      id: editingId,
      payload: {
        workDate: form.date,
        startTime: form.startsAt,
        endTime: form.endsAt,
        note: form.note,
      },
    });
  }

  function withdrawRequest(id: string) {
    confirm({
      title: 'Rút yêu cầu đăng ký ca?',
      description: 'Yêu cầu sẽ không còn trong danh sách chờ duyệt.',
      confirmLabel: 'Rút yêu cầu',
      tone: 'danger',
      onConfirm: () => withdraw.mutateAsync(id),
    });
  }

  return (
    <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-[1.25fr_1fr]">
      <StaffCard title={editingId ? 'Chỉnh sửa yêu cầu' : 'Đăng ký ca mới'}>
        <p className="mb-4 rounded-xl bg-surface-hover p-3 text-sm text-muted">
          Yêu cầu sẽ được gửi tới quản lý. Ca đã duyệt xuất hiện trong Lịch của tôi.
        </p>
        <form className="grid gap-4" onSubmit={submit}>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            Ngày làm
            <input
              className={fieldClass}
              min={staffDate()}
              onChange={(event) => setForm({ ...form, date: event.target.value })}
              required
              type="date"
              value={form.date}
            />
          </label>
          <div className="grid gap-3 min-[360px]:grid-cols-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Giờ bắt đầu
              <input
                className={fieldClass}
                onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
                required
                type="time"
                value={form.startsAt}
              />
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Giờ kết thúc
              <input
                className={fieldClass}
                onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
                required
                type="time"
                value={form.endsAt}
              />
            </label>
          </div>
          <label className="grid gap-1.5 text-sm font-medium">
            Ghi chú (tùy chọn)
            <textarea
              className={fieldClass}
              maxLength={500}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              rows={3}
              value={form.note}
            />
          </label>
          {error || save.isError ? (
            <p className="error-block" role="alert">
              {error || save.error?.message}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {editingId ? (
              <button className={secondaryAction} onClick={reset} type="button">
                Hủy sửa
              </button>
            ) : null}
            <Button className="gap-2 sm:w-auto" disabled={save.isPending} type="submit">
              <CalendarPlus className="size-4" aria-hidden="true" />
              {save.isPending ? 'Đang lưu…' : editingId ? 'Cập nhật yêu cầu' : 'Gửi yêu cầu'}
            </Button>
          </div>
        </form>
      </StaffCard>
      <StaffCard title="Yêu cầu của tôi">
        {requests.isPending ? (
          <p className="text-sm text-muted" role="status">
            Đang tải yêu cầu…
          </p>
        ) : requests.isError ? (
          <div className="error-block" role="alert">
            {requests.error.message}
            <button
              className="ml-2 underline"
              onClick={() => void requests.refetch()}
              type="button"
            >
              Thử lại
            </button>
          </div>
        ) : requests.data.data.length ? (
          <ul className="space-y-3">
            {requests.data.data.map((request) => (
              <li className="rounded-xl border border-border p-3 text-sm" key={request.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{displayDay(request.workDate.slice(0, 10), 'long')}</strong>
                  <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                    {requestStatus[request.status]}
                  </span>
                </div>
                <p className="mt-1 text-muted">
                  {staffTime(request.startsAt)} – {staffTime(request.endsAt)} ·{' '}
                  {request.branch.name}
                </p>
                {request.note ? (
                  <p className="mt-1 break-words text-muted">{request.note}</p>
                ) : null}
                {request.status === 'PENDING' ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      className={secondaryAction}
                      onClick={() => {
                        setForm({
                          date: request.workDate.slice(0, 10),
                          startsAt: staffTime(request.startsAt),
                          endsAt: staffTime(request.endsAt),
                          note: request.note ?? '',
                        });
                        setEditingId(request.id);
                        setError('');
                        save.reset();
                      }}
                      type="button"
                    >
                      Sửa
                    </button>
                    <button
                      className={secondaryAction}
                      onClick={() => withdrawRequest(request.id)}
                      type="button"
                    >
                      Rút yêu cầu
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface-hover p-4 text-sm text-muted">
            Chưa có yêu cầu đăng ký ca.
          </p>
        )}
        <StaffRequestPager
          page={page}
          pages={requests.data?.meta.totalPages ?? 0}
          onPage={setPage}
        />
        <Link className={`mt-4 ${secondaryAction}`} href={staffRoutes.mySchedule}>
          <CalendarDays className="size-4" aria-hidden="true" />
          Xem lịch của tôi
        </Link>
      </StaffCard>
    </div>
  );
}
