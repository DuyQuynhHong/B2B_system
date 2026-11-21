'use client';

import { ClipboardList, Download, Plus, Search } from 'lucide-react';
import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { appRoutes } from '@/lib/routes';

export default function ImportOrdersPage() {
  return (
    <ProtectedAuthShell description="" hidePageHeading title="Danh sách đơn nhập">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Danh sách đơn nhập</h1>
            <p>Quản lý các đơn nhập hàng từ nhà cung cấp.</p>
          </div>
          <div className="record-actions">
            <button className="btn" type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <Link className="btn btn-primary" href={appRoutes.createImportOrder}>
              <Plus className="size-4" />
              Tạo đơn nhập
            </Link>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm đơn nhập" placeholder="Tìm mã đơn nhập" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn nhập</th>
                  <th>Nhà cung cấp</th>
                  <th>Ngày nhập</th>
                  <th>Tổng tiền</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody />
            </table>
            <p className="empty-state">
              <ClipboardList className="mx-auto mb-2 size-8" />
              Chưa có đơn nhập.
            </p>
          </div>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
