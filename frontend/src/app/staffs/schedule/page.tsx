'use client';

import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function StaffSchedulePage() {
  const [open, setOpen] = useState(false);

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
            <button className="icon-button" type="button">
              <ChevronLeft />
            </button>
            <strong>Tháng 11, 2026</strong>
            <button className="icon-button" type="button">
              <ChevronRight />
            </button>
            <button className="btn" type="button">
              <CalendarDays className="size-4" />
              Hôm nay
            </button>
          </div>
          <div className="dashboard-empty" style={{ minHeight: '420px' }}>
            Chưa có lịch phân ca.
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Phân ca">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="schedule-staff">Nhân viên</label>
            <select className="input" id="schedule-staff">
              <option>Chọn nhân viên</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="schedule-shift">Ca làm</label>
            <select className="input" id="schedule-shift">
              <option>Ca sáng</option>
              <option>Ca chiều</option>
            </select>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu phân ca
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
