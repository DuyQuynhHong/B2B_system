'use client';

import { MapPin, PackageCheck, Search, Truck } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource, postResourceAction } from '@/features/workspace/retail.api';

export default function DeliveriesPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [isMine, setIsMine] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    orderId: '',
    recipientName: '',
    recipientPhone: '',
    deliveryAddress: '',
  });
  const [assignee, setAssignee] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: ['deliveries', isMine],
    queryFn: () => listResource(isMine ? 'deliveries/my' : 'deliveries', { limit: 100 }),
  });
  const orders = useQuery({
    queryKey: ['delivery-orders'],
    queryFn: () => listResource('orders', { limit: 100 }),
  });
  const users = useQuery({
    queryKey: ['delivery-users'],
    queryFn: () => listResource('users', { limit: 100 }),
  });
  const records = (query.data?.data ?? []).filter((record) =>
    `${record.code ?? ''} ${record.recipientName ?? ''}`
      .toLowerCase()
      .includes(keyword.toLowerCase()),
  );
  const create = useMutation({
    mutationFn: () => createResource('deliveries', form),
    onSuccess: async () => {
      setOpen(false);
      setForm({ orderId: '', recipientName: '', recipientPhone: '', deliveryAddress: '' });
      await client.invalidateQueries({ queryKey: ['deliveries'] });
    },
  });
  const action = useMutation({
    mutationFn: ({ id, name, body }: { id: string; name: string; body?: unknown }) =>
      postResourceAction(`/deliveries/${encodeURIComponent(id)}/${name}`, body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['deliveries'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Giao hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Vận hành</p>
            <h1>Giao hàng</h1>
            <p>Theo dõi các đơn đang giao và đã giao.</p>
          </div>
          <div className="record-actions">
            <button className="btn" onClick={() => setIsMine(!isMine)} type="button">
              <Truck className="size-4" />
              {isMine ? 'Tất cả đơn giao' : 'Đơn giao của tôi'}
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              Tạo đơn giao
            </button>
          </div>
        </div>
        <div className="summary-grid">
          <div className="card dashboard-kpi-card">
            <span>Chờ giao</span>
            <strong>{records.filter((record) => record.status === 'PENDING').length}</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Đang giao</span>
            <strong>{records.filter((record) => record.status === 'DELIVERING').length}</strong>
          </div>
          <div className="card dashboard-kpi-card">
            <span>Đã giao</span>
            <strong>{records.filter((record) => record.status === 'DELIVERED').length}</strong>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm giao hàng"
                placeholder="Tìm mã đơn hoặc khách hàng"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Địa chỉ giao</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <PackageCheck className="mr-2 inline size-4" />
                      {String(record.code ?? '—')}
                    </td>
                    <td>{String(record.recipientName ?? '—')}</td>
                    <td>
                      <MapPin className="mr-1 inline size-4" />
                      {String(record.deliveryAddress ?? '—')}
                    </td>
                    <td>{String(record.status ?? '—')}</td>
                    <td>
                      {record.status === 'PENDING' ? (
                        <>
                          <select
                            aria-label="Nhân viên giao hàng"
                            className="input"
                            onChange={(event) =>
                              setAssignee({ ...assignee, [record.id]: event.target.value })
                            }
                            value={assignee[record.id] ?? ''}
                          >
                            <option value="">Chọn nhân viên</option>
                            {users.data?.data.map((user) => (
                              <option key={user.id} value={user.id}>
                                {String(user.fullName ?? '')}
                              </option>
                            ))}
                          </select>
                          <button
                            className="text-link"
                            disabled={!assignee[record.id] || action.isPending}
                            onClick={() =>
                              action.mutate({
                                id: record.id,
                                name: 'assign',
                                body: { assignedTo: assignee[record.id] },
                              })
                            }
                            type="button"
                          >
                            Giao việc
                          </button>
                        </>
                      ) : null}
                      {record.status === 'ASSIGNED' ? (
                        <button
                          className="text-link"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: record.id, name: 'start' })}
                          type="button"
                        >
                          Bắt đầu
                        </button>
                      ) : null}
                      {record.status === 'DELIVERING' ? (
                        <button
                          className="text-link"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: record.id, name: 'complete' })}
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
            {query.isError || action.isError ? (
              <p className="error-block" role="alert">
                {query.error?.message ?? action.error?.message}
              </p>
            ) : null}
            {records.length === 0 ? <p className="empty-state">Không có đơn giao hàng.</p> : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo đơn giao hàng">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="delivery-order">Đơn bán</label>
            <select
              className="input"
              id="delivery-order"
              onChange={(event) => setForm({ ...form, orderId: event.target.value })}
              value={form.orderId}
            >
              <option value="">Chọn đơn bán</option>
              {orders.data?.data
                .filter((order) => order.channel === 'DELIVERY' && order.status === 'CONFIRMED')
                .map((order) => (
                  <option key={order.id} value={order.id}>
                    {String(order.code ?? order.id)}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="delivery-name">Người nhận</label>
            <input
              className="input"
              id="delivery-name"
              onChange={(event) => setForm({ ...form, recipientName: event.target.value })}
              value={form.recipientName}
            />
          </div>
          <div className="field">
            <label htmlFor="delivery-phone">Số điện thoại</label>
            <input
              className="input"
              id="delivery-phone"
              onChange={(event) => setForm({ ...form, recipientPhone: event.target.value })}
              value={form.recipientPhone}
            />
          </div>
          <div className="field">
            <label htmlFor="delivery-address">Địa chỉ</label>
            <input
              className="input"
              id="delivery-address"
              onChange={(event) => setForm({ ...form, deliveryAddress: event.target.value })}
              value={form.deliveryAddress}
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
              !form.orderId ||
              !form.recipientName.trim() ||
              !form.recipientPhone.trim() ||
              !form.deliveryAddress.trim() ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu đơn giao
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
