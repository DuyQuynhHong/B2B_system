'use client';

import { CalendarDays, Plus } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function StaffHolidaysPage() {
  const [open, setOpen] = useState(false);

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
              <tbody />
            </table>
            <p className="empty-state">
              <CalendarDays className="mx-auto mb-2 size-8" />
              Chưa có ngày lễ.
            </p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm ngày lễ">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="holiday-name">Tên ngày lễ</label>
            <input className="input" id="holiday-name" />
          </div>
          <div className="field">
            <label htmlFor="holiday-date">Ngày</label>
            <input className="input" id="holiday-date" type="date" />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
