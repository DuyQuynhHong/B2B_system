'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, RotateCcw, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { appRoutes } from '@/lib/routes';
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
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    orderId: '',
    orderItemId: '',
    quantity: '1',
    reason: '',
    condition: 'RESALABLE',
  });
  const returns = useQuery({
    queryKey: ['returns', keyword, status, page, pageSize],
    queryFn: () =>
      listResource('returns', { keyword, status: status || undefined, page, limit: pageSize }),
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
      <div className="orders-list-page order-returns-page">
        <header className="orders-list-heading">
          <nav aria-label="Đường dẫn" className="orders-list-breadcrumb">
            <Link href={appRoutes.dashboard}>Trang chủ</Link>
            <ChevronRight aria-hidden="true" />
            <Link href={appRoutes.orders}>Đơn hàng</Link>
            <ChevronRight aria-hidden="true" />
            <strong>Hoàn hàng</strong>
          </nav>
          <div className="orders-list-title-row">
            <div>
              <h1>Hoàn hàng</h1>
              <p>Tạo đơn hoàn và kiểm từng dòng hàng trả về</p>
            </div>
          </div>
        </header>
        <section className="orders-list-content">
          <div className="order-returns-toolbar">
            <label className="orders-list-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm đơn hoàn"
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
                placeholder="Mã đơn hoàn, mã đơn, khách hàng"
                value={keyword}
              />
            </label>
            <select
              aria-label="Trạng thái"
              className="orders-list-select"
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              value={status}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="DRAFT">Chờ xác nhận</option>
              <option value="CONFIRMED">Đã xác nhận</option>
              <option value="RECEIVED">Đã nhận hàng</option>
              <option value="REFUNDED">Đã hoàn tiền</option>
              <option value="COMPLETED">Hoàn thành</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>
            <button className="orders-list-create" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" />
              Tạo đơn hoàn
            </button>
          </div>
          {returns.isError || action.isError ? (
            <p className="error-block" role="alert">
              {returns.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <div className="orders-list-table-wrap">
            <table className="orders-list-table order-returns-table">
              <thead>
                <tr>
                  <th>Mã đơn hoàn</th>
                  <th>Đơn hàng</th>
                  <th>Lý do</th>
                  <th>Trạng thái</th>
                  <th>Số hàng</th>
                  <th>Ngày tạo</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {returns.data?.data.map((item) => (
                  <tr key={item.id}>
                    <td>{String(item.code ?? '')}</td>
                    <td>
                      {String(
                        orders.data?.data.find((order) => order.id === item.orderId)?.code ?? '—',
                      )}
                    </td>
                    <td>{String(item.reason ?? '')}</td>
                    <td>
                      <span className="orders-list-status">
                        {(
                          {
                            DRAFT: 'Chờ xác nhận',
                            CONFIRMED: 'Đã xác nhận',
                            RECEIVED: 'Đã nhận hàng',
                            REFUNDED: 'Đã hoàn tiền',
                            COMPLETED: 'Hoàn thành',
                            CANCELLED: 'Đã hủy',
                          } as Record<string, string>
                        )[String(item.status)] ?? String(item.status ?? '')}
                      </span>
                    </td>
                    <td>{String(item.totalQuantity ?? item.itemCount ?? '—')}</td>
                    <td>
                      {item.createdAt
                        ? new Date(String(item.createdAt)).toLocaleString('vi-VN')
                        : '—'}
                    </td>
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
            <div className="orders-list-state">
              <RotateCcw aria-hidden="true" />
              <strong>Chưa có đơn hoàn nào</strong>
              <span>Chưa có đơn hoàn nào phù hợp với bộ lọc hiện tại</span>
            </div>
          ) : null}
        </section>
        <PaginationFooter
          ariaLabel="Phân trang đơn hoàn"
          className="orders-list-pagination"
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          total={returns.data?.meta.total ?? 0}
          totalPages={returns.data?.meta.totalPages ?? 1}
          totalLabel="đơn hoàn"
          showRange
        />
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
