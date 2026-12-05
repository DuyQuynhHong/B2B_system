'use client';

import { Download, Package, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource } from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

export default function InventoryPage() {
  const columns = useTableColumns({
    code: 'Mã sản phẩm',
    name: 'Sản phẩm',
    warehouse: 'Kho',
    quantity: 'Tồn thực tế',
    status: 'Trạng thái',
  });
  const [keyword, setKeyword] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const location = useWorkspaceLocation();
  const branchScope = location?.kind === 'branches' ? location.id : undefined;
  const warehouseScope = location?.kind === 'warehouses' ? location.id : undefined;
  const activeWarehouseId = warehouseScope ?? warehouseId;
  const query = useQuery({
    queryKey: ['inventory', activeWarehouseId, branchScope],
    queryFn: () =>
      listResource('inventory', {
        warehouseId: activeWarehouseId,
        branchId: branchScope,
        limit: 100,
      }),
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
          {dataFileActionsEnabled ? (
            <button
              className="btn"
              disabled
              title="Chức năng xuất file đang được hoàn thiện"
              type="button"
            >
              <Download className="size-4" />
              Xuất tồn kho
            </button>
          ) : null}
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
          <TableToolbar className="module-list-header" columns={columns}>
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm tồn kho"
                placeholder="Tìm sản phẩm"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
            <SearchFilter
              ariaLabel="Lọc theo kho"
              onChange={setWarehouseId}
              disabled={Boolean(warehouseScope)}
              options={[
                { value: '', label: 'Tất cả kho' },
                ...(warehouses.data?.data.map((warehouse) => ({
                  value: warehouse.id,
                  label: String(warehouse.name ?? ''),
                })) ?? []),
              ]}
              value={activeWarehouseId}
            />
          </TableToolbar>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th {...columns.cell('code')}>{columns.label('code')}</th>
                  <th {...columns.cell('name')}>{columns.label('name')}</th>
                  <th {...columns.cell('warehouse')}>{columns.label('warehouse')}</th>
                  <th {...columns.cell('quantity')}>{columns.label('quantity')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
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
                      <td {...columns.cell('code')}>
                        <Package className="mr-2 inline size-4" />
                        {String(product?.code ?? '—')}
                      </td>
                      <td {...columns.cell('name')}>{String(product?.name ?? '—')}</td>
                      <td {...columns.cell('warehouse')}>{String(warehouse?.name ?? '—')}</td>
                      <td {...columns.cell('quantity')} className="number">
                        {String(record.quantity ?? '0')}
                      </td>
                      <td {...columns.cell('status')}>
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
