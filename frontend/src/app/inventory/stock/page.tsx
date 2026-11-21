'use client';

import { Download, Package, Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useWorkspaceModuleQuery } from '@/features/workspace/workspace.queries';

export default function InventoryPage() {
  const query = useWorkspaceModuleQuery('inventory');
  const [keyword, setKeyword] = useState('');
  const records = (query.data?.records ?? []).filter((record) =>
    `${record.code} ${record.name}`.toLowerCase().includes(keyword.toLowerCase()),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tồn kho">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Tồn kho</h1>
            <p>Theo dõi số lượng hàng hóa tại từng kho.</p>
          </div>
          <button className="btn" type="button">
            <Download className="size-4" />
            Xuất tồn kho
          </button>
        </div>
        <div className="summary-grid">
          <div className="card dashboard-kpi-card">
            <span>Tổng sản phẩm</span>
            <strong>{records.length}</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Sắp hết hàng</span>
            <strong>0</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Hết hàng</span>
            <strong>0</strong>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm tồn kho"
                placeholder="Tìm sản phẩm"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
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
                  <th>Mã sản phẩm</th>
                  <th>Sản phẩm</th>
                  <th>Kho</th>
                  <th>Tồn thực tế</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <Package className="mr-2 inline size-4" />
                      {record.code}
                    </td>
                    <td>{record.name}</td>
                    <td>{record.owner}</td>
                    <td className="number">0</td>
                    <td>
                      <span className="badge">{record.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {records.length === 0 ? <p className="empty-state">Chưa có dữ liệu tồn kho.</p> : null}
          </div>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
