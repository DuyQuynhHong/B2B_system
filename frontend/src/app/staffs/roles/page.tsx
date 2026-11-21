'use client';

import { Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function StaffRolesPage() {
  const [open, setOpen] = useState(false);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Phân quyền">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Nhân viên</p>
            <h1>Phân quyền</h1>
            <p>Thiết lập vai trò và quyền truy cập hệ thống.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm vai trò
          </button>
        </div>
        <section className="card module-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vai trò</th>
                  <th>Số nhân viên</th>
                  <th>Quyền truy cập</th>
                  <th />
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">
              <ShieldCheck className="mx-auto mb-2 size-8" />
              Chưa có vai trò.
            </p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm vai trò">
        <div className="field">
          <label htmlFor="role-name">Tên vai trò</label>
          <input className="input" id="role-name" />
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu vai trò
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
