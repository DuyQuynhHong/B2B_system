'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, RotateCcw, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { appRoutes } from '@/lib/routes';
import { SearchFilter } from '@/components/ui/search-filter';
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
  const [orderSearch, setOrderSearch] = useState('');
  const [orderPage, setOrderPage] = useState(1);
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
      listResource('returns', {
        keyword,
        workflowStatus: status || undefined,
        page,
        limit: pageSize,
      }),
  });
  const orders = useQuery({
    queryKey: ['return-orders', orderSearch, orderPage],
    queryFn: () =>
      listResource('orders', {
        keyword: orderSearch.trim(),
        status: 'COMPLETED',
        page: orderPage,
        limit: 10,
      }),
    enabled: open && Boolean(orderSearch.trim()) && !form.orderId,
  });
  const orderLookup = useQuery({
    queryKey: ['return-order-lookup'],
    queryFn: () => listResource('orders', { limit: 100 }),
  });
  const order = useQuery({
    queryKey: ['return-order-detail', form.orderId],
    queryFn: () => getResource<OrderDetail>(`/orders/${encodeURIComponent(form.orderId)}`),
    enabled: Boolean(form.orderId),
  });
  const matchingOrders = orders.data?.data ?? [];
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
            <SearchFilter
              ariaLabel="Trạng thái"
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả trạng thái' },
                { value: 'REQUESTED', label: 'Yêu cầu hoàn' },
                { value: 'INSPECTING', label: 'Đang kiểm tra hàng hoàn' },
                { value: 'PROCESSED', label: 'Hoàn tất xử lý' },
                { value: 'CANCELLED', label: 'Đã hủy' },
              ]}
              triggerClassName="orders-list-select"
              value={status}
            />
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
                        orderLookup.data?.data.find((order) => order.id === item.orderId)?.code ??
                          item.orderId ??
                          '—',
                      )}
                    </td>
                    <td>{String(item.reason ?? '')}</td>
                    <td>
                      <span className="orders-list-status">
                        {(
                          {
                            DRAFT: 'Yêu cầu hoàn',
                            CONFIRMED: 'Đang kiểm tra hàng hoàn',
                            RECEIVED: 'Đang kiểm tra hàng hoàn',
                            PARTIALLY_REFUNDED: 'Đang kiểm tra hàng hoàn',
                            REFUNDED: 'Đang kiểm tra hàng hoàn',
                            COMPLETED: 'Hoàn tất xử lý',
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
            {returns.data?.data.length === 0 ? (
              <div className="orders-list-state">
                <RotateCcw aria-hidden="true" />
                <strong>Chưa có đơn hoàn nào</strong>
                <span>Chưa có đơn hoàn nào phù hợp với bộ lọc hiện tại</span>
              </div>
            ) : null}
          </div>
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
      <Modal
        className="sm:max-w-2xl"
        onClose={() => setOpen(false)}
        open={open}
        title="Tạo đơn hoàn hàng"
        description="Chọn đơn đã xuất kho, nhập số lượng từng dòng khách trả về. Tồn kho chỉ thay đổi khi kiểm hàng."
      >
        <div className="form-grid">
          <div className="field form-grid-full">
            <label htmlFor="return-order">Tìm đơn hàng</label>
            <input
              autoFocus
              className="input"
              id="return-order"
              onChange={(event) => {
                setOrderSearch(event.target.value);
                setOrderPage(1);
                setForm({ ...form, orderId: '', orderItemId: '' });
              }}
              placeholder="Mã đơn, tên hoặc số điện thoại khách"
              value={orderSearch}
            />
            {!form.orderId && orderSearch.trim() ? (
              <div className="order-returns-suggestions">
                {orders.isLoading ? (
                  <p>Đang tìm đơn hàng...</p>
                ) : matchingOrders.length ? (
                  matchingOrders.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setForm({ ...form, orderId: item.id, orderItemId: '' });
                        setOrderSearch(String(item.code ?? ''));
                      }}
                      type="button"
                    >
                      <strong>{String(item.code ?? '')}</strong>
                      <span>{String(item.customerName ?? item.customerPhone ?? '')}</span>
                    </button>
                  ))
                ) : (
                  <p>Không tìm thấy đơn hàng có thể hoàn</p>
                )}
                {(orders.data?.meta.totalPages ?? 1) > 1 ? (
                  <div className="order-returns-suggestion-pages">
                    <button
                      disabled={orderPage <= 1}
                      onClick={() => setOrderPage(orderPage - 1)}
                      type="button"
                    >
                      Trước
                    </button>
                    <span>
                      Trang {orderPage}/{orders.data?.meta.totalPages}
                    </span>
                    <button
                      disabled={orderPage >= (orders.data?.meta.totalPages ?? 1)}
                      onClick={() => setOrderPage(orderPage + 1)}
                      type="button"
                    >
                      Tiếp
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {!form.orderId ? (
              <p className="order-returns-hint">
                Chỉ đơn đang vận chuyển, đã nhận hoặc hoàn thành mới hoàn được. Đơn chưa xuất kho
                thì hủy đơn.
              </p>
            ) : null}
          </div>
          {form.orderId ? (
            <>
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
            </>
          ) : null}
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
            Tạo đơn hoàn
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
