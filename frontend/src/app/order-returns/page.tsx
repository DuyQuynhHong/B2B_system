'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

interface OrderDetail extends RetailRecord {
  items: RetailRecord[];
}

export default function OrderReturnsPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    orderId: '',
    orderItemId: '',
    quantity: '1',
    reason: '',
    condition: 'RESALABLE',
  });
  const returns = useQuery({
    queryKey: ['returns', keyword],
    queryFn: () => listResource('returns', { keyword, limit: 100 }),
  });
  const orders = useQuery({
    queryKey: ['return-orders'],
    queryFn: () => listResource('orders', { limit: 100 }),
  });
  const order = useQuery({
    queryKey: ['return-order-detail', form.orderId],
    queryFn: () => getResource<OrderDetail>(`/orders/${encodeURIComponent(form.orderId)}`),
    enabled: Boolean(form.orderId),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('returns', {
        orderId: form.orderId,
        reason: form.reason.trim(),
        items: [
          { orderItemId: form.orderItemId, quantity: form.quantity, condition: form.condition },
        ],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ orderId: '', orderItemId: '', quantity: '1', reason: '', condition: 'RESALABLE' });
      await client.invalidateQueries({ queryKey: ['returns'] });
    },
  });
  const action = useMutation({
    mutationFn: ({ id, name, body }: { id: string; name: string; body?: unknown }) =>
      postResourceAction(`/returns/${encodeURIComponent(id)}/${name}`, body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['returns'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hoàn hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Hoàn hàng</h1>
            <p>Tiếp nhận hàng trả và xử lý hoàn tiền.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo phiếu trả
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm phiếu trả"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã phiếu"
                value={keyword}
              />
            </label>
          </div>
          {returns.isError || action.isError ? (
            <p className="error-block" role="alert">
              {returns.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Đơn bán</th>
                  <th>Lý do</th>
                  <th>Tiền hoàn</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {returns.data?.data.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <ArrowLeftRight className="mr-2 inline size-4" />
                      {String(item.code ?? '')}
                    </td>
                    <td>
                      {String(
                        orders.data?.data.find((order) => order.id === item.orderId)?.code ?? '—',
                      )}
                    </td>
                    <td>{String(item.reason ?? '')}</td>
                    <td>{Number(item.refundAmount ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>{String(item.status ?? '')}</td>
                    <td>
                      {item.status === 'DRAFT' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: item.id, name: 'confirm' })}
                          type="button"
                        >
                          Xác nhận
                        </button>
                      ) : null}
                      {item.status === 'CONFIRMED' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: item.id, name: 'receive' })}
                          type="button"
                        >
                          Nhận hàng
                        </button>
                      ) : null}
                      {item.status === 'RECEIVED' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() =>
                            action.mutate({
                              id: item.id,
                              name: 'refund',
                              body: { method: 'CASH', idempotencyKey: crypto.randomUUID() },
                            })
                          }
                          type="button"
                        >
                          Hoàn tiền mặt
                        </button>
                      ) : null}
                      {item.status === 'REFUNDED' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: item.id, name: 'complete' })}
                          type="button"
                        >
                          Hoàn tất
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {returns.data?.data.length === 0 ? (
            <p className="empty-state">Chưa có phiếu trả hàng.</p>
          ) : null}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo phiếu trả hàng">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="return-order">Đơn bán đã hoàn tất</label>
            <select
              className="input"
              id="return-order"
              onChange={(event) =>
                setForm({ ...form, orderId: event.target.value, orderItemId: '' })
              }
              value={form.orderId}
            >
              <option value="">Chọn đơn</option>
              {orders.data?.data
                .filter((item) => item.status === 'COMPLETED')
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {String(item.code ?? '')}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="return-item">Hàng trả</label>
            <select
              className="input"
              id="return-item"
              onChange={(event) => setForm({ ...form, orderItemId: event.target.value })}
              value={form.orderItemId}
            >
              <option value="">Chọn dòng hàng</option>
              {order.data?.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {String(item.productId ?? item.comboId ?? item.id)} ·{' '}
                  {String(item.quantity ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="return-quantity">Số lượng</label>
            <input
              className="input"
              id="return-quantity"
              min="0.001"
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
              step="any"
              type="number"
              value={form.quantity}
            />
          </div>
          <div className="field">
            <label htmlFor="return-condition">Tình trạng</label>
            <select
              className="input"
              id="return-condition"
              onChange={(event) => setForm({ ...form, condition: event.target.value })}
              value={form.condition}
            >
              <option value="RESALABLE">Bán lại được</option>
              <option value="DAMAGED">Hư hỏng</option>
              <option value="DEFECTIVE">Lỗi</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="return-reason">Lý do</label>
            <input
              className="input"
              id="return-reason"
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
              value={form.reason}
            />
          </div>
        </div>
        {order.isError || create.isError ? (
          <p className="field-error" role="alert">
            {order.error?.message ?? create.error?.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.orderId ||
              !form.orderItemId ||
              !form.reason.trim() ||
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
