'use client';

import { Download, Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function ExchangeSuppliersPage() {
  const [open, setOpen] = useState(false);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhà cung cấp">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Nhà cung cấp</h1>
            <p>Quản lý danh sách nhà cung cấp và công nợ.</p>
          </div>
          <div className="record-actions">
            <button className="btn" type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" />
              Thêm nhà cung cấp
            </button>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm nhà cung cấp" placeholder="Tìm tên, mã nhà cung cấp" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã nhà cung cấp</th>
                  <th>Tên nhà cung cấp</th>
                  <th>Số điện thoại</th>
                  <th>Công nợ</th>
                  <th />
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">Chưa có nhà cung cấp.</p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm nhà cung cấp">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="exchange-supplier-code">Mã nhà cung cấp</label>
            <input className="input" id="exchange-supplier-code" />
          </div>
          <div className="field">
            <label htmlFor="exchange-supplier-name">Tên nhà cung cấp</label>
            <input className="input" id="exchange-supplier-name" />
          </div>
          <div className="field">
            <label htmlFor="exchange-supplier-phone">Số điện thoại</label>
            <input className="input" id="exchange-supplier-phone" />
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
