'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { useState } from 'react';

import { StaffRequestPager, secondaryAction } from '@/app/staff/staff-ui';
import {
  displayDay,
  staffRequestsKey,
  staffRequestsResource,
  staffTime,
  useStaffRequests,
} from '@/app/staff/staff-workspace';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/auth.store';
import { updateResourceAction } from '@/features/workspace/retail.api';

export function StaffRequestReview() {
  const allowed = useAuthStore((state) =>
    state.session?.user.permissions.includes('employee-schedules.write'),
  );
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const requests = useStaffRequests(page, true, Boolean(allowed && open));
  const client = useQueryClient();
  const confirm = useActionConfirmation();
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      updateResourceAction(`/${staffRequestsResource}/${id}/review`, { status }),
    onSuccess: async (_, { status }) => {
      setPage(1);
      await Promise.all([
        client.invalidateQueries({ queryKey: staffRequestsKey }),
        client.invalidateQueries({ queryKey: ['employee-schedules'] }),
        client.invalidateQueries({ queryKey: ['staff-schedules'] }),
      ]);
      notify(status === 'APPROVED' ? 'Đã duyệt và phân ca.' : 'Đã từ chối yêu cầu.');
    },
  });

  if (!allowed) {
    return null;
  }

  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} type="button">
        <ClipboardList className="size-4" aria-hidden="true" />
        Duyệt đăng ký cũ
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Yêu cầu đăng ký ca cũ"
        closeDisabled={review.isPending}
      >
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
                <strong>{request.user.fullName}</strong>
                <p className="mt-1 text-muted">
                  {request.branch.name} · {displayDay(request.workDate.slice(0, 10))}
                </p>
                <p>
                  {staffTime(request.startsAt)} – {staffTime(request.endsAt)}
                </p>
                {request.note ? (
                  <p className="mt-1 break-words text-muted">{request.note}</p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    className={secondaryAction}
                    disabled={review.isPending}
                    onClick={() =>
                      confirm({
                        title: 'Từ chối yêu cầu đăng ký ca?',
                        description: request.user.fullName,
                        confirmLabel: 'Từ chối',
                        onConfirm: () => review.mutateAsync({ id: request.id, status: 'REJECTED' }),
                      })
                    }
                    type="button"
                  >
                    Từ chối
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={review.isPending}
                    onClick={() => review.mutate({ id: request.id, status: 'APPROVED' })}
                    type="button"
                  >
                    Duyệt ca
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface-hover p-4 text-sm text-muted">
            Chưa có yêu cầu chờ duyệt.
          </p>
        )}
        {review.isError ? (
          <p className="error-block mt-3" role="alert">
            {review.error.message}
          </p>
        ) : null}
        <StaffRequestPager
          page={page}
          pages={requests.data?.meta.totalPages ?? 0}
          onPage={setPage}
        />
      </Modal>
    </>
  );
}
