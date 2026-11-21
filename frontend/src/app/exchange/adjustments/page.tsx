'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource, postResourceAction } from '@/features/workspace/retail.api';

export default function StockAdjustmentsPage() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [form, setForm] = useState({
    warehouseId: '',
    productId: '',
    actualQuantity: '0',
    reason: '',
  });
  const adjustments = useQuery({
    queryKey: ['stock-adjustments'],
    queryFn: () => listResource('stock-adjustments', { limit: 100 }),
  });
  const warehouses = useQuery({
    queryKey: ['stock-adjustment-warehouses'],
    queryFn: () => listResource('warehouses', { limit: 100 }),
  });
  const products = useQuery({
    queryKey: ['stock-adjustment-products'],
    queryFn: () => listResource('products', { limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('stock-adjustments', {
        warehouseId: form.warehouseId,
        reason: form.reason.trim(),
        items: [{ productId: form.productId, actualQuantity: form.actualQuantity }],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ warehouseId: '', productId: '', actualQuantity: '0', reason: '' });
      await client.invalidateQueries({ queryKey: ['stock-adjustments'] });
    },
  });
  const action = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      postResourceAction(`/stock-adjustments/${encodeURIComponent(id)}/${name}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['stock-adjustments'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
  const records = (adjustments.data?.data ?? []).filter((adjustment) =>
    String(adjustment.code ?? '')
      .toLowerCase()
      .includes(keyword.toLowerCase()),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Điều chỉnh tồn kho">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Điều chỉnh tồn kho</h1>
            <p>Ghi nhận chênh lệch khi kiểm đếm kho.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo phiếu điều chỉnh
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm phiếu điều chỉnh"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã phiếu"
                value={keyword}
              />
            </label>
          </div>
          {adjustments.isError || action.isError ? (
            <p className="error-block" role="alert">
              {adjustments.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Kho</th>
                  <th>Lý do</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {records.map((adjustment) => (
                  <tr key={adjustment.id}>
                    <td>
                      <Package className="mr-2 inline size-4" />
                      {String(adjustment.code ?? '')}
                    </td>
                    <td>
                      {String(
                        warehouses.data?.data.find(
                          (warehouse) => warehouse.id === adjustment.warehouseId,
                        )?.name ?? '—',
                      )}
                    </td>
                    <td>{String(adjustment.reason ?? '')}</td>
                    <td>{String(adjustment.status ?? '')}</td>
                    <td>
                      {adjustment.status === 'DRAFT' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: adjustment.id, name: 'confirm' })}
                          type="button"
                        >
                          Xác nhận
                        </button>
                      ) : null}
                      {adjustment.status === 'CONFIRMED' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: adjustment.id, name: 'post' })}
                          type="button"
                        >
                          Ghi sổ kho
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {records.length === 0 ? <p className="empty-state">Chưa có phiếu điều chỉnh.</p> : null}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo phiếu điều chỉnh">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="adjustment-warehouse">Kho kiểm đếm</label>
            <select
              className="input"
              id="adjustment-warehouse"
              onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
              value={form.warehouseId}
            >
              <option value="">Chọn kho</option>
              {warehouses.data?.data.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {String(warehouse.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="adjustment-product">Hàng hóa</label>
            <select
              className="input"
              id="adjustment-product"
              onChange={(event) => setForm({ ...form, productId: event.target.value })}
              value={form.productId}
            >
              <option value="">Chọn hàng hóa</option>
              {products.data?.data.map((product) => (
                <option key={product.id} value={product.id}>
                  {String(product.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="adjustment-quantity">Số lượng thực tế</label>
            <input
              className="input"
              id="adjustment-quantity"
              min="0"
              onChange={(event) => setForm({ ...form, actualQuantity: event.target.value })}
              step="any"
              type="number"
              value={form.actualQuantity}
            />
          </div>
          <div className="field">
            <label htmlFor="adjustment-reason">Lý do</label>
            <input
              className="input"
              id="adjustment-reason"
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
              value={form.reason}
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
          <button
            className="btn btn-primary"
            disabled={
              !form.warehouseId ||
              !form.productId ||
              !form.reason.trim() ||
              Number(form.actualQuantity) < 0 ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu phiếu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
