'use client';

import { ArrowLeft, Plus, Search } from 'lucide-react';
import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { appRoutes } from '@/lib/routes';

export default function CreateImportOrderPage() {
  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tạo đơn nhập">
      <div className="page">
        <Link className="back-to-list" href={appRoutes.importOrders}>
          <ArrowLeft className="size-4" />
          Quay lại danh sách đơn nhập
        </Link>
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Tạo đơn nhập</h1>
            <p>Chọn nhà cung cấp và thêm sản phẩm vào đơn nhập.</p>
          </div>
          <button className="btn btn-primary" type="button">
            Lưu đơn nhập
          </button>
        </div>
        <section className="card modal-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="import-supplier">Nhà cung cấp</label>
              <select className="input" id="import-supplier">
                <option>Chọn nhà cung cấp</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="import-warehouse">Kho nhập</label>
              <select className="input" id="import-warehouse">
                <option>Kho tổng</option>
              </select>
            </div>
          </div>
          <div className="line-editor">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm sản phẩm nhập" placeholder="Tìm sản phẩm để thêm vào đơn" />
            </div>
            <div className="empty-state">Chưa có sản phẩm trong đơn nhập.</div>
            <button className="btn" type="button">
              <Plus className="size-4" />
              Thêm sản phẩm
            </button>
          </div>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
