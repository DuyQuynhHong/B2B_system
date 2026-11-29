'use client';

import { CalendarDays, CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { Button } from '@/components/ui/button';
import { staffRoutes } from '@/lib/routes';

import { StaffCard, fieldClass, secondaryAction } from '../../staff-ui';
import {
  displayDay,
  staffDate,
  useStaffAccount,
  useStaffLocal,
  type ShiftDraft,
} from '../../staff-workspace';

const emptyDrafts: ShiftDraft[] = [];
const emptyForm = { date: '', startsAt: '', endsAt: '', note: '' };

export default function StaffRegisterSchedulePage() {
  const account = useStaffAccount();
  const drafts = useStaffLocal((state) => state.drafts[account] ?? emptyDrafts);
  const saveDraft = useStaffLocal((state) => state.saveDraft);
  const removeDraft = useStaffLocal((state) => state.removeDraft);
  const confirm = useActionConfirmation();
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState('');

  function reset() {
    setForm(emptyForm);
    setEditingId(undefined);
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.date < staffDate() || form.endsAt <= form.startsAt) {
      setError('Chọn ngày từ hôm nay và giờ kết thúc sau giờ bắt đầu.');

      return;
    }

    saveDraft(account, { ...form, note: form.note.trim(), id: editingId ?? crypto.randomUUID() });
    notify(editingId ? 'Đã cập nhật bản nháp trên thiết bị.' : 'Đã lưu bản nháp trên thiết bị.');
    reset();
  }

  function deleteDraft(id: string) {
    confirm({
      title: 'Xóa bản nháp đăng ký ca?',
      description: 'Bản nháp này sẽ bị xóa khỏi thiết bị.',
      confirmLabel: 'Xóa bản nháp',
      tone: 'danger',
      onConfirm: async () => {
        removeDraft(account, id);

        if (editingId === id) {
          reset();
        }

        notify('Đã xóa bản nháp.');
      },
    });
  }

  return (
    <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-[1.25fr_1fr]">
      <StaffCard title={editingId ? 'Chỉnh sửa bản nháp' : 'Đăng ký ca mới'}>
        <p className="mb-4 rounded-xl bg-surface-hover p-3 text-sm text-muted">
          Bản nháp chỉ lưu trên thiết bị này. Ca được phân công xuất hiện trong Lịch của tôi.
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
          {error ? (
            <p className="error-block" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {editingId ? (
              <button className={secondaryAction} onClick={reset} type="button">
                Hủy sửa
              </button>
            ) : null}
            <Button className="gap-2 sm:w-auto" type="submit">
              <CalendarPlus className="size-4" aria-hidden="true" />
              {editingId ? 'Cập nhật bản nháp' : 'Lưu bản nháp'}
            </Button>
          </div>
        </form>
      </StaffCard>
      <StaffCard title="Bản nháp trên thiết bị">
        {drafts.length ? (
          <ul className="space-y-3">
            {[...drafts]
              .sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt))
              .map((draft) => (
                <li className="rounded-xl border border-border p-3 text-sm" key={draft.id}>
                  <strong>{displayDay(draft.date, 'long')}</strong>
                  <p className="mt-1 text-muted">
                    {draft.startsAt} – {draft.endsAt}
                  </p>
                  {draft.note ? <p className="mt-1 break-words text-muted">{draft.note}</p> : null}
                  <div className="mt-2 flex gap-2">
                    <button
                      className={secondaryAction}
                      onClick={() => {
                        setForm({
                          date: draft.date,
                          startsAt: draft.startsAt,
                          endsAt: draft.endsAt,
                          note: draft.note,
                        });
                        setEditingId(draft.id);
                        setError('');
                      }}
                      type="button"
                    >
                      Sửa
                    </button>
                    <button
                      className={secondaryAction}
                      onClick={() => deleteDraft(draft.id)}
                      type="button"
                    >
                      Xóa
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface-hover p-4 text-sm text-muted">
            Chưa có bản nháp đăng ký ca.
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
