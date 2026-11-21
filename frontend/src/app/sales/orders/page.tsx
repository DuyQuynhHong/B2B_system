'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

function label(record: RetailRecord): string {
  return String(record.name ?? record.code ?? record.id);
}

export default function SalesOrdersPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const permissions = user?.permissions ?? [];
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<RetailRecord | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: '', method: 'CASH' });
  const [form, setForm] = useState({
    branchId: '',
    warehouseId: '',
    customerId: '',
    productId: '',
    quantity: '1',
    channel: 'POS',
  });
  const orders = useQuery({
    queryKey: ['orders', user?.businessId, page, keyword],
    queryFn: () => listResource('orders', { page, limit: 20, keyword }),
    enabled: permissions.includes('orders.read'),
  });
  const branches = useQuery({
    queryKey: ['lookup', 'branches', user?.businessId],
    queryFn: () => listResource('branches', { limit: 100 }),
    enabled: permissions.includes('branches.read'),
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
  const customers = useQuery({
    queryKey: ['lookup', 'customers', user?.businessId],
    queryFn: () => listResource('customers', { limit: 100 }),
    enabled: permissions.includes('customers.read'),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('orders', {
        branchId: form.branchId,
        warehouseId: form.warehouseId,
        customerId: form.customerId || undefined,
        channel: form.channel,
        items: [{ productId: form.productId, quantity: form.quantity }],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({
        branchId: '',
        warehouseId: '',
        customerId: '',
        productId: '',
        quantity: '1',
        channel: 'POS',
      });
      await client.invalidateQueries({ queryKey: ['orders'] });
      await client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  const confirm = useMutation({
    mutationFn: (id: string) => postResourceAction(`/orders/${encodeURIComponent(id)}/confirm`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['orders'] });
      await client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  const pay = useMutation({
    mutationFn: () =>
      postResourceAction(`/orders/${encodeURIComponent(selectedOrder!.id)}/payments`, {
        method: paymentForm.method,
        amount: paymentForm.amount,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: async () => {
      setSelectedOrder(null);
      await client.invalidateQueries({ queryKey: ['orders'] });
      await client.invalidateQueries({ queryKey: ['cashbook'] });
    },
  });
  const complete = useMutation({
    mutationFn: (id: string) => postResourceAction(`/orders/${encodeURIComponent(id)}/complete`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['orders'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
      await client.invalidateQueries({ queryKey: ['dashboard'] });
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
    <ProtectedAuthShell description="" hidePageHeading title="Đơn bán hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Đơn bán hàng</h1>
            <p>Quản lý đơn hàng và trạng thái xử lý.</p>
          </div>
          {permissions.includes('orders.write') ? (
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" /> Tạo đơn hàng
            </button>
          ) : null}
        </div>
        <section className="card module-card">
          <form className="module-list-header" onSubmit={submitSearch}>
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm đơn hàng"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm mã đơn hàng"
                type="search"
                value={search}
              />
            </div>
            <button className="btn" type="submit">
              Tìm
            </button>
          </form>
          {orders.isPending ? <p role="status">Đang tải đơn hàng...</p> : null}
          {orders.isError ? (
            <p className="error-block" role="alert">
              {orders.error.message}
            </p>
          ) : null}
          {confirm.isError ? (
            <p className="error-block" role="alert">
              {confirm.error.message}
            </p>
          ) : null}
          {complete.isError ? (
            <p className="error-block" role="alert">
              {complete.error.message}
            </p>
          ) : null}
          {orders.data ? (
            <>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Mã đơn</th>
                      <th>Khách hàng</th>
                      <th>Tổng tiền</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.data.data.map((order) => (
                      <tr key={order.id}>
                        <td>{String(order.code ?? '—')}</td>
                        <td>
                          {label(
                            customers.data?.data.find((item) => item.id === order.customerId) ?? {
                              id: '—',
                            },
                          )}
                        </td>
                        <td>{Number(order.totalAmount ?? 0).toLocaleString('vi-VN')} ₫</td>
                        <td>{String(order.status ?? '—')}</td>
                        <td>
                          {order.status === 'DRAFT' && permissions.includes('orders.confirm') ? (
                            <button
                              className="btn"
                              disabled={confirm.isPending}
                              onClick={() => confirm.mutate(order.id)}
                              type="button"
                            >
                              Xác nhận
                            </button>
                          ) : null}
                          {order.status !== 'DRAFT' &&
                          order.status !== 'CANCELLED' &&
                          order.paymentStatus !== 'PAID' &&
                          permissions.includes('payments.write') ? (
                            <button
                              className="btn"
                              onClick={() => {
                                setSelectedOrder(order);
                                setPaymentForm({
                                  amount: String(order.totalAmount ?? ''),
                                  method: 'CASH',
                                });
                              }}
                              type="button"
                            >
                              Thu tiền
                            </button>
                          ) : null}
                          {order.paymentStatus === 'PAID' &&
                          order.status !== 'COMPLETED' &&
                          permissions.includes('orders.complete') ? (
                            <button
                              className="btn"
                              disabled={complete.isPending}
                              onClick={() => complete.mutate(order.id)}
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
              {orders.data.data.length === 0 ? (
                <p className="empty-state">Chưa có đơn hàng.</p>
              ) : null}
              <div className="modal-footer">
                <span>{orders.data.meta.total} đơn hàng</span>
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
                  disabled={page >= orders.data.meta.totalPages}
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
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo đơn hàng">
        <form onSubmit={submitForm}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="order-branch">Chi nhánh *</label>
              <select
                className="input"
                id="order-branch"
                onChange={(event) =>
                  setForm({ ...form, branchId: event.target.value, warehouseId: '' })
                }
                required
                value={form.branchId}
              >
                <option value="">Chọn chi nhánh</option>
                {branches.data?.data.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {label(branch)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="order-warehouse">Kho *</label>
              <select
                className="input"
                id="order-warehouse"
                onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
                required
                value={form.warehouseId}
              >
                <option value="">Chọn kho</option>
                {warehouses.data?.data
                  .filter((warehouse) => warehouse.branchId === form.branchId)
                  .map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {label(warehouse)}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="order-customer">Khách hàng</label>
              <select
                className="input"
                id="order-customer"
                onChange={(event) => setForm({ ...form, customerId: event.target.value })}
                value={form.customerId}
              >
                <option value="">Khách lẻ</option>
                {customers.data?.data.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {label(customer)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="order-channel">Kênh bán</label>
              <select
                className="input"
                id="order-channel"
                onChange={(event) => setForm({ ...form, channel: event.target.value })}
                value={form.channel}
              >
                <option value="POS">Tại quầy</option>
                <option value="DELIVERY">Giao hàng</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="order-product">Sản phẩm *</label>
              <select
                className="input"
                id="order-product"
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
            <div className="field">
              <label htmlFor="order-quantity">Số lượng *</label>
              <input
                className="input"
                id="order-quantity"
                min="0.001"
                onChange={(event) => setForm({ ...form, quantity: event.target.value })}
                required
                step="any"
                type="number"
                value={form.quantity}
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
      <Modal
        onClose={() => setSelectedOrder(null)}
        open={Boolean(selectedOrder)}
        title={`Thu tiền đơn ${String(selectedOrder?.code ?? '')}`}
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor="order-payment-amount">Số tiền</label>
            <input
              className="input"
              id="order-payment-amount"
              min="0.01"
              onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })}
              type="number"
              value={paymentForm.amount}
            />
          </div>
          <div className="field">
            <label htmlFor="order-payment-method">Phương thức</label>
            <select
              className="input"
              id="order-payment-method"
              onChange={(event) => setPaymentForm({ ...paymentForm, method: event.target.value })}
              value={paymentForm.method}
            >
              <option value="CASH">Tiền mặt</option>
              <option value="BANK_TRANSFER">Chuyển khoản</option>
              <option value="CARD">Thẻ</option>
              <option value="E_WALLET">Ví điện tử</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
        </div>
        {pay.isError ? (
          <p className="field-error" role="alert">
            {pay.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setSelectedOrder(null)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={Number(paymentForm.amount) <= 0 || pay.isPending}
            onClick={() => pay.mutate()}
            type="button"
          >
            Ghi nhận thanh toán
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
