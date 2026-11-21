'use client';

import { Plus, Search, Tags } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function BrandsPage() {
  const [open, setOpen] = useState(false);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Thương hiệu">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Thương hiệu</h1>
            <p>Quản lý thương hiệu của hàng hóa.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm thương hiệu
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm thương hiệu" placeholder="Tìm thương hiệu" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên thương hiệu</th>
                  <th>Số hàng hóa</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">
              <Tags className="mx-auto mb-2 size-8" />
              Chưa có thương hiệu.
            </p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm thương hiệu">
        <div className="field">
          <label htmlFor="brand-name">Tên thương hiệu</label>
          <input className="input" id="brand-name" />
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu thương hiệu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
