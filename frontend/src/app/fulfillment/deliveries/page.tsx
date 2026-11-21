'use client';

import { MapPin, PackageCheck, Search, Truck } from 'lucide-react';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useWorkspaceModuleQuery } from '@/features/workspace/workspace.queries';

export default function DeliveriesPage() {
  const query = useWorkspaceModuleQuery('deliveries');
  const [keyword, setKeyword] = useState('');
  const records = (query.data?.records ?? []).filter((record) =>
    `${record.code} ${record.name}`.toLowerCase().includes(keyword.toLowerCase()),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Giao hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Vận hành</p>
            <h1>Giao hàng</h1>
            <p>Theo dõi các đơn đang giao và đã giao.</p>
          </div>
          <button className="btn" type="button">
            <Truck className="size-4" />
            Đơn giao của tôi
          </button>
        </div>
        <div className="summary-grid">
          <div className="card dashboard-kpi-card">
            <span>Chờ giao</span>
            <strong>0</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Đang giao</span>
            <strong>0</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Đã giao</span>
            <strong>0</strong>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm giao hàng"
                placeholder="Tìm mã đơn hoặc khách hàng"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Địa chỉ giao</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <PackageCheck className="mr-2 inline size-4" />
                      {record.code}
                    </td>
                    <td>{record.name}</td>
                    <td>
                      <MapPin className="mr-1 inline size-4" />
                      {record.owner}
                    </td>
                    <td>{record.status}</td>
                    <td>
                      <button className="text-link" type="button">
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {records.length === 0 ? <p className="empty-state">Không có đơn giao hàng.</p> : null}
          </div>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
