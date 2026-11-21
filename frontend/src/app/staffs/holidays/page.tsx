'use client';

import { CalendarDays, Plus } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function StaffHolidaysPage() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', holidayDate: '' });
  const client = useQueryClient();
  const holidays = useQuery({ queryKey: ['holidays'], queryFn: () => listResource('holidays') });
  const create = useMutation({
    mutationFn: () => createResource('holidays', form),
    onSuccess: async () => {
      setForm({ name: '', holidayDate: '' });
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['holidays'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Ngày lễ">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Nhân viên</p>
            <h1>Ngày lễ</h1>
            <p>Thiết lập các ngày nghỉ lễ trong năm.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm ngày lễ
          </button>
        </div>
        <section className="card module-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ngày lễ</th>
                  <th>Ngày bắt đầu</th>
                  <th>Ngày kết thúc</th>
                  <th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {holidays.data?.data.map((holiday) => (
                  <tr key={holiday.id}>
                    <td>{String(holiday.name ?? '')}</td>
                    <td>{String(holiday.holidayDate ?? '').slice(0, 10)}</td>
                    <td>{String(holiday.holidayDate ?? '').slice(0, 10)}</td>
                    <td>{String(holiday.description ?? '—')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {holidays.isError ? (
              <p className="error-block" role="alert">
                {holidays.error.message}
              </p>
            ) : null}
            {holidays.data?.data.length === 0 ? (
              <p className="empty-state">
                <CalendarDays className="mx-auto mb-2 size-8" />
                Chưa có ngày lễ.
              </p>
            ) : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm ngày lễ">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="holiday-name">Tên ngày lễ</label>
            <input
              className="input"
              id="holiday-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="holiday-date">Ngày</label>
            <input
              className="input"
              id="holiday-date"
              onChange={(event) => setForm({ ...form, holidayDate: event.target.value })}
              type="date"
              value={form.holidayDate}
            />
          </div>
        </div>
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!form.name.trim() || !form.holidayDate || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
