'use client';

import { Download, Package, Search, SlidersHorizontal } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource } from '@/features/workspace/retail.api';

export default function InventoryPage() {
  const [keyword, setKeyword] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const query = useQuery({
    queryKey: ['inventory', warehouseId],
    queryFn: () => listResource('inventory', { warehouseId, limit: 100 }),
  });
  const products = useQuery({
    queryKey: ['inventory-products'],
    queryFn: () => listResource('products', { limit: 100 }),
  });
  const warehouses = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => listResource('warehouses', { limit: 100 }),
  });
  const records = (query.data?.data ?? []).filter((record) => {
    const product = products.data?.data.find((item) => item.id === record.productId);

    return `${product?.code ?? ''} ${product?.name ?? ''}`
      .toLowerCase()
      .includes(keyword.toLowerCase());
  });
  const lowStock = records.filter(
    (record) => Number(record.quantity) <= Number(record.reorderLevel),
  );
  const outOfStock = records.filter((record) => Number(record.quantity) <= 0);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tồn kho">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Tồn kho</h1>
            <p>Theo dõi số lượng hàng hóa tại từng kho.</p>
          </div>
          <button
            className="btn"
            disabled
            title="Chức năng xuất file đang được hoàn thiện"
            type="button"
          >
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
            <strong>{lowStock.length}</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Hết hàng</span>
            <strong>{outOfStock.length}</strong>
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
            <label className="module-search">
              <SlidersHorizontal className="size-4" />
              <select
                aria-label="Lọc theo kho"
                className="input"
                onChange={(event) => setWarehouseId(event.target.value)}
                value={warehouseId}
              >
                <option value="">Tất cả kho</option>
                {warehouses.data?.data.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {String(warehouse.name ?? '')}
                  </option>
                ))}
              </select>
            </label>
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
                {records.map((record) => {
                  const product = products.data?.data.find((item) => item.id === record.productId);
                  const warehouse = warehouses.data?.data.find(
                    (item) => item.id === record.warehouseId,
                  );

                  return (
                    <tr key={record.id}>
                      <td>
                        <Package className="mr-2 inline size-4" />
                        {String(product?.code ?? '—')}
                      </td>
                      <td>{String(product?.name ?? '—')}</td>
                      <td>{String(warehouse?.name ?? '—')}</td>
                      <td className="number">{String(record.quantity ?? '0')}</td>
                      <td>
                        <span className="badge">
                          {Number(record.quantity) <= 0
                            ? 'Hết hàng'
                            : Number(record.quantity) <= Number(record.reorderLevel)
                              ? 'Sắp hết'
                              : 'Còn hàng'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {query.isError ? (
              <p className="error-block" role="alert">
                {query.error.message}
              </p>
            ) : null}
            {records.length === 0 ? <p className="empty-state">Chưa có dữ liệu tồn kho.</p> : null}
          </div>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
