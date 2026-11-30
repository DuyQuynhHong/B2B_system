'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { CatalogImage } from '@/features/catalog/catalog-image';
import { QuantityInput } from '@/components/ui/quantity-input';
import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource, postResourceAction } from '@/features/workspace/retail.api';

export default function StockTransfersPage() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [form, setForm] = useState({
    sourceWarehouseId: '',
    targetWarehouseId: '',
    productId: '',
    quantity: '1',
    note: '',
  });
  const transfers = useQuery({
    queryKey: ['stock-transfers'],
    queryFn: () => listResource('stock-transfers', { limit: 100 }),
  });
  const warehouses = useQuery({
    queryKey: ['stock-transfer-warehouses'],
    queryFn: () => listResource('warehouses', { limit: 100 }),
  });
  const products = useQuery({
    queryKey: ['stock-transfer-products'],
    queryFn: () => listResource('products', { limit: 100 }),
  });
  const create = useMutation({
    meta: { successMessage: 'Đã tạo phiếu chuyển kho.' },
    mutationFn: () =>
      createResource('stock-transfers', {
        sourceWarehouseId: form.sourceWarehouseId,
        targetWarehouseId: form.targetWarehouseId,
        note: form.note.trim() || undefined,
        items: [{ productId: form.productId, quantity: form.quantity }],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({
        sourceWarehouseId: '',
        targetWarehouseId: '',
        productId: '',
        quantity: '1',
        note: '',
      });
      await client.invalidateQueries({ queryKey: ['stock-transfers'] });
    },
  });
  const action = useMutation({
    meta: { successMessage: 'Đã cập nhật phiếu chuyển kho.' },
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      postResourceAction(`/stock-transfers/${encodeURIComponent(id)}/${name}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['stock-transfers'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
      await Promise.all([
        client.invalidateQueries({ queryKey: ['products'] }),
        client.invalidateQueries({ queryKey: ['combos'] }),
      ]);
    },
  });
  const selectedProduct = products.data?.data.find((product) => product.id === form.productId);
  const records = (transfers.data?.data ?? []).filter((transfer) =>
    String(transfer.code ?? '')
      .toLowerCase()
      .includes(keyword.toLowerCase()),
  );
  const warehouseName = (id: unknown) =>
    String(warehouses.data?.data.find((warehouse) => warehouse.id === id)?.name ?? '—');

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Chuyển kho">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Chuyển kho</h1>
            <p>Điều chuyển hàng hóa giữa các kho của chuỗi.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo phiếu chuyển
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm phiếu chuyển"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã phiếu"
                value={keyword}
              />
            </label>
          </div>
          {transfers.isError || action.isError ? (
            <p className="error-block" role="alert">
              {transfers.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Kho xuất</th>
                  <th>Kho nhận</th>
                  <th>Ngày chuyển</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {records.map((transfer) => (
                  <tr key={transfer.id}>
                    <td>
                      <ArrowLeftRight className="mr-2 inline size-4" />
                      {String(transfer.code ?? '')}
                    </td>
                    <td>{warehouseName(transfer.sourceWarehouseId)}</td>
                    <td>{warehouseName(transfer.targetWarehouseId)}</td>
                    <td>{String(transfer.transferDate ?? '').slice(0, 10)}</td>
                    <td>{String(transfer.status ?? '')}</td>
                    <td>
                      {transfer.status === 'DRAFT' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: transfer.id, name: 'send' })}
                          type="button"
                        >
                          Xuất kho
                        </button>
                      ) : null}
                      {transfer.status === 'IN_TRANSIT' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: transfer.id, name: 'receive' })}
                          type="button"
                        >
                          Xác nhận nhận
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {records.length === 0 ? <p className="empty-state">Chưa có phiếu chuyển kho.</p> : null}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo phiếu chuyển kho">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="transfer-source">Kho xuất</label>
            <select
              className="input"
              id="transfer-source"
              onChange={(event) => setForm({ ...form, sourceWarehouseId: event.target.value })}
              value={form.sourceWarehouseId}
            >
              <option value="">Chọn kho xuất</option>
              {warehouses.data?.data.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {String(warehouse.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transfer-target">Kho nhận</label>
            <select
              className="input"
              id="transfer-target"
              onChange={(event) => setForm({ ...form, targetWarehouseId: event.target.value })}
              value={form.targetWarehouseId}
            >
              <option value="">Chọn kho nhận</option>
              {warehouses.data?.data
                .filter((warehouse) => warehouse.id !== form.sourceWarehouseId)
                .map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {String(warehouse.name ?? '')}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transfer-product">Hàng hóa</label>
            <div className="flex items-center gap-3">
              {selectedProduct ? <CatalogImage src={selectedProduct.imageUrl} /> : null}
              <select
                className="input min-w-0 flex-1"
                id="transfer-product"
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
          </div>
          <div className="field">
            <label htmlFor="transfer-quantity">Số lượng</label>
            <QuantityInput
              id="transfer-quantity"
              min="0.001"
              onValueChange={(value) => setForm({ ...form, quantity: value })}
              step="any"

              value={form.quantity}
            />
          </div>
          <div className="field">
            <label htmlFor="transfer-note">Ghi chú</label>
            <input
              className="input"
              id="transfer-note"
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
          <button
            className="btn btn-primary"
            disabled={
              !form.sourceWarehouseId ||
              !form.targetWarehouseId ||
              form.sourceWarehouseId === form.targetWarehouseId ||
              !form.productId ||
              Number(form.quantity) <= 0 ||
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
