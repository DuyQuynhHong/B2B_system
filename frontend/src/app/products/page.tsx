'use client';

import { Download, FileUp, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function ProductsPage() {
  const [open, setOpen] = useState(false);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hàng hóa">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Hàng hóa</h1>
            <p>Quản lý danh sách sản phẩm, giá bán và tồn kho.</p>
          </div>
          <div className="record-actions">
            <button className="btn" type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn" type="button">
              <FileUp className="size-4" />
              Nhập file
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" />
              Thêm hàng hóa
            </button>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm hàng hóa" placeholder="Tìm tên, mã hàng hóa" />
            </div>
            <button className="btn" type="button">
              <SlidersHorizontal className="size-4" />
              Bộ lọc
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã hàng hóa</th>
                  <th>Tên hàng hóa</th>
                  <th>Nhóm hàng</th>
                  <th>Giá bán</th>
                  <th>Tồn kho</th>
                  <th />
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">Chưa có hàng hóa.</p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm hàng hóa">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="item-code">Mã hàng hóa</label>
            <input className="input" id="item-code" />
          </div>
          <div className="field">
            <label htmlFor="item-name">Tên hàng hóa</label>
            <input className="input" id="item-name" />
          </div>
          <div className="field">
            <label htmlFor="item-price">Giá bán</label>
            <input className="input" id="item-price" type="number" />
          </div>
          <div className="field">
            <label htmlFor="item-category">Nhóm hàng</label>
            <select className="input" id="item-category">
              <option>Chọn nhóm hàng</option>
            </select>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu hàng hóa
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
