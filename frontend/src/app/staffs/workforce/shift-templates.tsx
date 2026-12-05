'use client';

import { useMutation } from '@tanstack/react-query';
import { Clock3, Pencil, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { RequiredMark } from '@/components/ui/required-mark';
import { useAuthStore } from '@/features/auth/auth.store';
import { createResource, updateResource } from '@/features/workspace/retail.api';
import {
  sameDayWorkWindowError,
  shiftTemplateLabel,
  shiftTemplatesResource,
  useShiftTemplates,
  type ShiftTemplate,
  type ShiftTemplateScope,
} from '@/features/workspace/workforce-api';
import { apiClient } from '@/lib/api/client';

const emptyTemplate = { name: '', startTime: '08:00', endTime: '17:00' };
const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

function formatTimeInput(input: string) {
  const time = input.trim();

  if (/^\d{3,4}$/.test(time)) {
    return `${time.slice(0, 2)}:${time.slice(2)}`;
  }

  if (/^\d:\d{2}$/.test(time)) {
    return `0${time}`;
  }

  return input;
}

export function ShiftTemplatesButton({ scope }: { scope: ShiftTemplateScope }) {
  const [open, setOpen] = useState(false);
  const scopeKey = scope.kind === 'company' ? scope.kind : `${scope.kind}:${scope.locationId}`;
  const canWrite = useAuthStore((state) => {
    const user = state.session?.user;

    return Boolean(user?.managedLocation || user?.permissions.includes('employee-schedules.write'));
  });

  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} type="button">
        <Clock3 aria-hidden="true" className="size-4" /> Ca mẫu
      </button>
      <Modal
        className="sm:max-w-lg"
        description={scope.kind === 'company' ? 'Toàn bộ chuỗi' : undefined}
        onClose={() => setOpen(false)}
        open={open}
        title={canWrite ? 'Quản lý ca mẫu' : 'Ca mẫu'}
      >
        {open ? <ShiftTemplatesEditor canWrite={canWrite} key={scopeKey} scope={scope} /> : null}
      </Modal>
    </>
  );
}

function ShiftTemplatesEditor({
  canWrite,
  scope,
}: {
  canWrite: boolean;
  scope: ShiftTemplateScope;
}) {
  const [editingId, setEditingId] = useState<string>();
  const [form, setForm] = useState(emptyTemplate);
  const timeHintId = useId();
  const templates = useShiftTemplates(scope, true);
  const confirm = useActionConfirmation();
  const save = useMutation({
    mutationFn: (fields: typeof emptyTemplate) => {
      const data = { ...fields, ...scope };

      return editingId
        ? updateResource(shiftTemplatesResource, editingId, data)
        : createResource(shiftTemplatesResource, data);
    },
    onSuccess: async () => {
      notify(editingId ? 'Đã cập nhật ca mẫu.' : 'Đã thêm ca mẫu.');
      resetForm();
      await templates.refetch();
    },
  });
  const remove = useMutation({
    mutationFn: (template: ShiftTemplate) =>
      apiClient.delete(`/${shiftTemplatesResource}/${template.id}?${new URLSearchParams(scope)}`),
    onSuccess: async (_, template) => {
      if (editingId === template.id) {
        resetForm();
      }

      notify('Đã xóa ca mẫu.');
      await templates.refetch();
    },
  });
  const startTime = form.startTime.trim();
  const endTime = form.endTime.trim();
  const validStart = timePattern.test(startTime);
  const validEnd = timePattern.test(endTime);
  const invalidFormat = [startTime, endTime].some(
    (time) => (time.length >= 5 || /[^0-9:]/.test(time)) && !timePattern.test(time),
  );
  const timeError = validStart && validEnd ? sameDayWorkWindowError(startTime, endTime) : null;
  const name = form.name.trim();
  const fields = name && validStart && validEnd && !timeError ? { name, startTime, endTime } : null;
  const busy = save.isPending || remove.isPending;

  function resetForm() {
    setEditingId(undefined);
    setForm(emptyTemplate);
    save.reset();
  }

  function edit(template: ShiftTemplate) {
    const { id, ...fields } = template;

    setEditingId(id);
    setForm(fields);
    save.reset();
  }

  return (
    <div className="grid gap-4">
      {canWrite ? (
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();

            if (fields && !busy) {
              save.mutate(fields);
            }
          }}
        >
          <label className="field">
            <span>
              Tên ca <RequiredMark />
            </span>
            <input
              className="input"
              maxLength={100}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Ca hành chính"
              required
              value={form.name}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field min-w-0">
              <span>
                Giờ bắt đầu <RequiredMark />
              </span>
              <input
                aria-describedby={timeHintId}
                className="input"
                inputMode="numeric"
                onChange={(event) =>
                  setForm({ ...form, startTime: formatTimeInput(event.target.value) })
                }
                placeholder="HH:mm"
                required
                value={form.startTime}
              />
            </label>
            <label className="field min-w-0">
              <span>
                Giờ kết thúc <RequiredMark />
              </span>
              <input
                aria-describedby={timeHintId}
                className="input"
                inputMode="numeric"
                onChange={(event) =>
                  setForm({ ...form, endTime: formatTimeInput(event.target.value) })
                }
                placeholder="HH:mm"
                required
                value={form.endTime}
              />
            </label>
          </div>
          <p className="text-sm text-muted" id={timeHintId}>
            Nhập giờ 24 tiếng. Ví dụ 08:00–12:00 là từ 8 giờ sáng đến 12 giờ trưa.
          </p>
          {invalidFormat || timeError || save.isError ? (
            <p className="error-block" role="alert">
              {invalidFormat
                ? 'Nhập giờ theo dạng HH:mm, từ 00:00 đến 23:59.'
                : (timeError ?? save.error?.message)}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {editingId ? (
              <button className="btn" disabled={busy} onClick={resetForm} type="button">
                Hủy sửa
              </button>
            ) : null}
            <button className="btn btn-primary" disabled={busy || !fields} type="submit">
              {save.isPending ? 'Đang lưu…' : editingId ? 'Lưu thay đổi' : 'Thêm ca mẫu'}
            </button>
          </div>
        </form>
      ) : null}
      <section className="border-t border-border pt-4">
        <h3 className="mb-2 text-sm font-semibold">Ca mẫu hiện có</h3>
        {templates.isPending ? (
          <p className="text-sm text-muted" role="status">
            Đang tải ca mẫu…
          </p>
        ) : templates.isError ? (
          <p className="error-block" role="alert">
            {templates.error.message}
          </p>
        ) : templates.data.length ? (
          <ul className="grid gap-2">
            {templates.data.map((template) => (
              <li
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                key={template.id}
              >
                <div className="min-w-0 wrap-anywhere">
                  <span>{shiftTemplateLabel(template)}</span>
                  {sameDayWorkWindowError(template.startTime, template.endTime) ? (
                    <span className="mt-0.5 block text-xs text-error-text">Cần sửa giờ ca mẫu</span>
                  ) : null}
                </div>
                {canWrite ? (
                  <div className="flex gap-1">
                    <button
                      aria-label={`Sửa ${template.name}`}
                      className="icon-button"
                      disabled={busy}
                      onClick={() => edit(template)}
                      type="button"
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                    </button>
                    <button
                      aria-label={`Xóa ${template.name}`}
                      className="icon-button text-danger"
                      disabled={busy}
                      onClick={() =>
                        confirm({
                          title: 'Xóa ca mẫu?',
                          description: template.name,
                          confirmLabel: 'Xóa ca mẫu',
                          onConfirm: () => remove.mutateAsync(template),
                        })
                      }
                      type="button"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted">
            Chưa có ca mẫu nào.
          </p>
        )}
      </section>
    </div>
  );
}
