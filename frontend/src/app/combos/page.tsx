'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function CombosPage() {
  const [open, setOpen] = useState(false);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Combo">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Combo</h1>
            <p>Quản lý các gói sản phẩm bán kèm.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm combo
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm combo" placeholder="Tìm combo" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã combo</th>
                  <th>Tên combo</th>
                  <th>Số sản phẩm</th>
                  <th>Giá bán</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">Chưa có combo.</p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm combo">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="combo-code">Mã combo</label>
            <input className="input" id="combo-code" />
          </div>
          <div className="field">
            <label htmlFor="combo-name">Tên combo</label>
            <input className="input" id="combo-name" />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Tiếp tục
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
