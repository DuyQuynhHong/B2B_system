'use client';

import { FolderTree, Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function CategoriesPage() {
  const [open, setOpen] = useState(false);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Danh mục">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Danh mục</h1>
            <p>Phân loại hàng hóa theo nhóm.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm danh mục
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm danh mục" placeholder="Tìm danh mục" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên danh mục</th>
                  <th>Danh mục cha</th>
                  <th>Số hàng hóa</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">
              <FolderTree className="mx-auto mb-2 size-8" />
              Chưa có danh mục.
            </p>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm danh mục">
        <div className="field">
          <label htmlFor="category-name">Tên danh mục</label>
          <input className="input" id="category-name" />
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu danh mục
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
