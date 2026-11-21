'use client';

import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function StaffSchedulePage() {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date());
  const [form, setForm] = useState({
    userId: '',
    branchId: '',
    workDate: '',
    startsAt: '08:00',
    endsAt: '17:00',
  });
  const client = useQueryClient();
  const users = useQuery({
    queryKey: ['users', 'schedule'],
    queryFn: () => listResource('users', { limit: 100 }),
  });
  const branches = useQuery({
    queryKey: ['branches', 'schedule'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const from = new Date(month.getFullYear(), month.getMonth(), 1).toISOString().slice(0, 10);
  const to = new Date(month.getFullYear(), month.getMonth() + 1, 0).toISOString().slice(0, 10);
  const schedules = useQuery({
    queryKey: ['employee-schedules', from, to],
    queryFn: () => listResource('employee-schedules', { from, to, limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('employee-schedules', {
        userId: form.userId,
        branchId: form.branchId,
        workDate: form.workDate,
        startsAt: new Date(`${form.workDate}T${form.startsAt}:00`).toISOString(),
        endsAt: new Date(`${form.workDate}T${form.endsAt}:00`).toISOString(),
      }),
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['employee-schedules'] });
    },
  });
  const changeMonth = (offset: number) => {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Lịch làm">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Nhân viên</p>
            <h1>Lịch làm</h1>
            <p>Phân ca và theo dõi lịch làm việc.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Phân ca
          </button>
        </div>
        <section className="card">
          <div className="ikiot-report-toolbar">
            <button className="icon-button" onClick={() => changeMonth(-1)} type="button">
              <ChevronLeft />
            </button>
            <strong>
              Tháng {month.getMonth() + 1}, {month.getFullYear()}
            </strong>
            <button className="icon-button" onClick={() => changeMonth(1)} type="button">
              <ChevronRight />
            </button>
            <button className="btn" onClick={() => setMonth(new Date())} type="button">
              <CalendarDays className="size-4" />
              Hôm nay
            </button>
          </div>
          {schedules.isError ? (
            <p className="error-block" role="alert">
              {schedules.error.message}
            </p>
          ) : null}
          {schedules.data?.data.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Nhân viên</th>
                    <th>Chi nhánh</th>
                    <th>Giờ bắt đầu</th>
                    <th>Giờ kết thúc</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.data.data.map((schedule) => (
                    <tr key={schedule.id}>
                      <td>{String(schedule.workDate ?? '').slice(0, 10)}</td>
                      <td>
                        {String(
                          users.data?.data.find((user) => user.id === schedule.userId)?.fullName ??
                            '—',
                        )}
                      </td>
                      <td>
                        {String(
                          branches.data?.data.find((branch) => branch.id === schedule.branchId)
                            ?.name ?? '—',
                        )}
                      </td>
                      <td>
                        {new Date(String(schedule.startsAt)).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td>
                        {new Date(String(schedule.endsAt)).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td>{String(schedule.status ?? '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="dashboard-empty" style={{ minHeight: '420px' }}>
              Chưa có lịch phân ca.
            </div>
          )}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Phân ca">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="schedule-staff">Nhân viên</label>
            <select
              className="input"
              id="schedule-staff"
              onChange={(event) => setForm({ ...form, userId: event.target.value })}
              value={form.userId}
            >
              <option value="">Chọn nhân viên</option>
              {users.data?.data.map((user) => (
                <option key={user.id} value={user.id}>
                  {String(user.fullName ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="schedule-branch">Chi nhánh</label>
            <select
              className="input"
              id="schedule-branch"
              onChange={(event) => setForm({ ...form, branchId: event.target.value })}
              value={form.branchId}
            >
              <option value="">Chọn chi nhánh</option>
              {branches.data?.data.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {String(branch.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="schedule-date">Ngày</label>
            <input
              className="input"
              id="schedule-date"
              onChange={(event) => setForm({ ...form, workDate: event.target.value })}
              type="date"
              value={form.workDate}
            />
          </div>
          <div className="field">
            <label htmlFor="schedule-start">Bắt đầu</label>
            <input
              className="input"
              id="schedule-start"
              onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
              type="time"
              value={form.startsAt}
            />
          </div>
          <div className="field">
            <label htmlFor="schedule-end">Kết thúc</label>
            <input
              className="input"
              id="schedule-end"
              onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
              type="time"
              value={form.endsAt}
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
            disabled={
              !form.userId ||
              !form.branchId ||
              !form.workDate ||
              form.endsAt <= form.startsAt ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu phân ca
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
