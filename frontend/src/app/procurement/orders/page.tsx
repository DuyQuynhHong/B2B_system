'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { RequiredMark } from '@/components/ui/required-mark';
import { MoneyInput } from '@/components/ui/money-input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { QuantityInput } from '@/components/ui/quantity-input';
import { CatalogImage } from '@/features/catalog/catalog-image';
import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

function label(record: RetailRecord): string {
  return String(record.name ?? record.code ?? record.id);
}

export default function PurchaseOrdersPage() {
  const workspaceFilters = useWorkspaceLocationFilters();
  const columns = useTableColumns({
    code: 'Mã đơn',
    supplier: 'Nhà cung cấp',
    total: 'Tổng tiền',
    status: 'Trạng thái',
    actions: 'Thao tác',
  });
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const permissions = user?.permissions ?? [];
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    supplierId: '',
    warehouseId: '',
    productId: '',
    quantity: '1',
    unitPrice: '',
    note: '',
  });
  const purchases = useQuery({
    queryKey: ['purchases', user?.businessId, workspaceFilters, page, keyword],
    queryFn: () => listResource('purchases', { ...workspaceFilters, page, limit: 20, keyword }),
    enabled: permissions.includes('purchases.read'),
  });
  const suppliers = useQuery({
    queryKey: ['lookup', 'suppliers', user?.businessId],
    queryFn: () => listResource('suppliers', { limit: 100 }),
    enabled: permissions.includes('suppliers.read'),
  });
  const warehouses = useQuery({
    queryKey: ['lookup', 'warehouses', user?.businessId],
    queryFn: () => listResource('warehouses', { limit: 100 }),
    enabled: permissions.includes('warehouses.read'),
  });
  const products = useQuery({
    queryKey: ['lookup', 'products', user?.businessId],
    queryFn: () => listResource('products', { limit: 100 }),
    enabled: permissions.includes('products.read'),
  });
  const selectedProduct = products.data?.data.find((product) => product.id === form.productId);
  const create = useMutation({
    meta: { successMessage: 'Đã tạo đơn nhập hàng.' },
    mutationFn: () =>
      createResource('purchases', {
        supplierId: form.supplierId,
        warehouseId: form.warehouseId,
        note: form.note || undefined,
        items: [
          {
            productId: form.productId,
            quantity: form.quantity,
            unitPrice: form.unitPrice,
          },
        ],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({
        supplierId: '',
        warehouseId: '',
        productId: '',
        quantity: '1',
        unitPrice: '',
        note: '',
      });
      await client.invalidateQueries({ queryKey: ['purchases'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
  const action = useMutation({
    meta: { successMessage: 'Đã cập nhật đơn nhập hàng.' },
    mutationFn: ({ id, step }: { id: string; step: 'confirm' | 'complete' }) =>
      postResourceAction(`/purchases/${encodeURIComponent(id)}/${step}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['purchases'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setKeyword(search.trim());
  };
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Danh sách đơn nhập">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Danh sách đơn nhập</h1>
            <p>Theo dõi đơn nhập hàng từ nhà cung cấp.</p>
          </div>
          {permissions.includes('purchases.write') ? (
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" /> Tạo đơn nhập
            </button>
          ) : null}
        </div>
        <section className="card module-card">
          <TableToolbar columns={columns}>
            <form className="module-list-header" onSubmit={submitSearch}>
              <div className="module-search">
                <Search className="size-4" />
                <input
                  aria-label="Tìm đơn nhập"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm mã đơn nhập"
                  type="search"
                  value={search}
                />
              </div>
              <button className="btn" type="submit">
                Tìm
              </button>
            </form>
          </TableToolbar>
          {purchases.isPending ? <p role="status">Đang tải đơn nhập...</p> : null}
          {purchases.isError ? (
            <p className="error-block" role="alert">
              {purchases.error.message}
            </p>
          ) : null}
          {action.isError ? (
            <p className="error-block" role="alert">
              {action.error.message}
            </p>
          ) : null}
          {purchases.data ? (
            <>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th {...columns.cell('code')}>{columns.label('code')}</th>
                      <th {...columns.cell('supplier')}>{columns.label('supplier')}</th>
                      <th {...columns.cell('total')}>{columns.label('total')}</th>
                      <th {...columns.cell('status')}>{columns.label('status')}</th>
                      <th {...columns.cell('actions')}>{columns.label('actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchases.data.data.map((purchase) => (
                      <tr key={purchase.id}>
                        <td {...columns.cell('code')}>{String(purchase.code ?? '—')}</td>
                        <td {...columns.cell('supplier')}>
                          {label(
                            suppliers.data?.data.find(
                              (item) => item.id === purchase.supplierId,
                            ) ?? { id: '—' },
                          )}
                        </td>
                        <td {...columns.cell('total')}>
                          {Number(purchase.totalAmount ?? 0).toLocaleString('vi-VN')} ₫
                        </td>
                        <td {...columns.cell('status')}>{String(purchase.status ?? '—')}</td>
                        <td {...columns.cell('actions')}>
                          {purchase.status === 'DRAFT' &&
                          permissions.includes('purchases.confirm') ? (
                            <button
                              className="btn"
                              disabled={action.isPending}
                              onClick={() => action.mutate({ id: purchase.id, step: 'confirm' })}
                              type="button"
                            >
                              Xác nhận
                            </button>
                          ) : null}
                          {purchase.status === 'CONFIRMED' &&
                          permissions.includes('purchases.complete') ? (
                            <button
                              className="btn"
                              disabled={action.isPending}
                              onClick={() => action.mutate({ id: purchase.id, step: 'complete' })}
                              type="button"
                            >
                              Hoàn tất nhập
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {purchases.data.data.length === 0 ? (
                <p className="empty-state">Chưa có đơn nhập.</p>
              ) : null}
              <div className="modal-footer">
                <span>{purchases.data.meta.total} đơn nhập</span>
                <button
                  className="btn"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                  type="button"
                >
                  Trước
                </button>
                <button
                  className="btn"
                  disabled={page >= purchases.data.meta.totalPages}
                  onClick={() => setPage(page + 1)}
                  type="button"
                >
                  Tiếp
                </button>
              </div>
            </>
          ) : null}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo đơn nhập">
        <form onSubmit={submitForm}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="purchase-supplier">
                Nhà cung cấp
                <RequiredMark />
              </label>
              <select
                className="input"
                id="purchase-supplier"
                onChange={(event) => setForm({ ...form, supplierId: event.target.value })}
                required
                value={form.supplierId}
              >
                <option value="">Chọn nhà cung cấp</option>
                {suppliers.data?.data.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {label(supplier)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="purchase-warehouse">
                Kho nhập
                <RequiredMark />
              </label>
              <select
                className="input"
                id="purchase-warehouse"
                onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
                required
                value={form.warehouseId}
              >
                <option value="">Chọn kho</option>
                {warehouses.data?.data.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {label(warehouse)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="purchase-product">
                Sản phẩm
                <RequiredMark />
              </label>
              <div className="flex items-center gap-3">
                {selectedProduct ? <CatalogImage src={selectedProduct.imageUrl} /> : null}
                <select
                  className="input min-w-0 flex-1"
                  id="purchase-product"
                  onChange={(event) => setForm({ ...form, productId: event.target.value })}
                  required
                  value={form.productId}
                >
                  <option value="">Chọn sản phẩm</option>
                  {products.data?.data.map((product) => (
                    <option key={product.id} value={product.id}>
                      {label(product)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="purchase-quantity">
                Số lượng
                <RequiredMark />
              </label>
              <QuantityInput
                id="purchase-quantity"
                min="0.001"
                onValueChange={(value) => setForm({ ...form, quantity: value })}
                required
                step="any"

                value={form.quantity}
              />
            </div>
            <div className="field">
              <label htmlFor="purchase-price">
                Giá nhập
                <RequiredMark />
              </label>
              <MoneyInput
                className="input"
                id="purchase-price"
                onValueChange={(rawValue) => setForm({ ...form, unitPrice: rawValue })}
                required
                value={form.unitPrice}
              />
            </div>
            <div className="field">
              <label htmlFor="purchase-note">Ghi chú</label>
              <input
                className="input"
                id="purchase-note"
                onChange={(event) => setForm({ ...form, note: event.target.value })}
                value={form.note}
              />
            </div>
          </div>
          {create.isError ? (
            <p className="field-error" role="alert">
              {create.error.message}
            </p>
          ) : null}
          <div className="modal-footer">
            <button className="btn" onClick={() => setOpen(false)} type="button">
              Hủy
            </button>
            <button className="btn btn-primary" disabled={create.isPending} type="submit">
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </ProtectedAuthShell>
  );
}
