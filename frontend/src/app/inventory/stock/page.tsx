'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { Download, Package, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';

import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<RetailRecord>();
  const location = useWorkspaceLocation();
  const branchScope = location?.kind === 'branches' ? location.id : undefined;
  const warehouseScope = location?.kind === 'warehouses' ? location.id : undefined;
  const activeWarehouseId = warehouseScope ?? warehouseId;
  const filters = {
    warehouseId: activeWarehouseId,
    branchId: branchScope,
    keyword: keyword.trim(),
  };
  const query = useQuery({
    queryKey: ['inventory', filters, page, pageSize],
    queryFn: () => listResource('inventory', { ...filters, page, limit: pageSize }),
  });
  const lowStock = useQuery({
    queryKey: ['inventory', 'low-stock', filters],
    queryFn: () => listResource('inventory/low-stock', { ...filters, limit: 1 }),
  });
  const outOfStock = useQuery({
    queryKey: ['inventory', 'out-of-stock', filters],
    queryFn: () => listResource('inventory/out-of-stock', { ...filters, limit: 1 }),
  });
  const warehouses = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => listResource('warehouses', { limit: 100 }),
  });
  const records = query.data?.data ?? [];

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tồn kho">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>
              <WorkspacePageTitle title="Tồn kho" />
            </h1>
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
            <span>Sản phẩm theo vị trí</span>
            <strong>{query.data?.meta.total ?? '—'}</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Sắp hết hàng</span>
            <strong>{lowStock.data?.meta.total ?? '—'}</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Hết hàng</span>
            <strong>{outOfStock.data?.meta.total ?? '—'}</strong>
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
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <SearchFilter
              ariaLabel="Lọc theo kho"
              onChange={(value) => {
                setWarehouseId(value);
                setPage(1);
              }}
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
                  const available = Number(record.quantity) - Number(record.reservedQuantity ?? 0);

                  return (
                    <DetailTableRow key={record.id} onOpen={() => setSelected(record)}>
                      <td {...columns.cell('code')}>
                        <Package className="mr-2 inline size-4" />
                        {String(record.productCode ?? '—')}
                      </td>
                      <td {...columns.cell('name')}>{String(record.productName ?? '—')}</td>
                      <td {...columns.cell('warehouse')}>{String(record.warehouseName ?? '—')}</td>
                      <td {...columns.cell('quantity')} className="number">
                        {String(record.quantity ?? '0')}
                      </td>
                      <td {...columns.cell('status')}>
                        <span className="badge">
                          {available <= 0
                            ? 'Hết hàng'
                            : available <= Number(record.reorderLevel)
                              ? 'Sắp hết'
                              : 'Còn hàng'}
                        </span>
                      </td>
                    </DetailTableRow>
                  );
                })}
              </tbody>
            </table>
            {query.isError ? (
              <p className="error-block" role="alert">
                {query.error.message}
              </p>
            ) : null}
            {query.isPending ? (
              <p className="empty-state" role="status">
                Đang tải tồn kho…
              </p>
            ) : null}
            {query.isSuccess && records.length === 0 ? (
              <p className="empty-state">Chưa có dữ liệu tồn kho.</p>
            ) : null}
          </div>
        </section>
        <PaginationFooter
          isLoading={query.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={query.data?.meta.total ?? 0}
          totalLabel="dòng tồn kho"
          totalPages={query.data?.meta.totalPages ?? 1}
        />
      </div>
      {selected ? (
        <Modal
          open
          onClose={() => setSelected(undefined)}
          title={`Tồn kho · ${String(selected.productName ?? selected.productCode ?? '')}`}
        >
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ['Mã sản phẩm', String(selected.productCode ?? '—')],
              ['Địa điểm', String(selected.warehouseName ?? '—')],
              ['Tồn thực tế', String(selected.quantity ?? '0')],
              ['Đang giữ', String(selected.reservedQuantity ?? '0')],
              [
                'Khả dụng',
                String(Number(selected.quantity ?? 0) - Number(selected.reservedQuantity ?? 0)),
              ],
              ['Ngưỡng tồn tối thiểu', String(selected.reorderLevel ?? '0')],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="wrap-anywhere font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      ) : null}
    </ProtectedAuthShell>
  );
}
