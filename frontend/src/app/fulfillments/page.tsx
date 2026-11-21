'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Search } from 'lucide-react';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource, postResourceAction } from '@/features/workspace/retail.api';

export default function FulfillmentsPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const orders = useQuery({
    queryKey: ['fulfillment-orders'],
    queryFn: () => listResource('orders', { limit: 100 }),
  });
  const action = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      postResourceAction(`/orders/${encodeURIComponent(id)}/${name}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['fulfillment-orders'] });
      await client.invalidateQueries({ queryKey: ['orders'] });
    },
  });
  const records = (orders.data?.data ?? []).filter(
    (order) =>
      order.channel === 'DELIVERY' &&
      ['CONFIRMED', 'PACKING', 'READY_TO_DELIVER'].includes(String(order.status)) &&
      String(order.code ?? '')
        .toLowerCase()
        .includes(keyword.toLowerCase()),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đóng đơn">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Vận hành</p>
            <h1>Đóng đơn</h1>
            <p>Chuẩn bị đơn giao và chuyển sang trạng thái sẵn sàng giao.</p>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm đơn cần đóng"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã đơn"
                value={keyword}
              />
            </label>
          </div>
          {orders.isError || action.isError ? (
            <p className="error-block" role="alert">
              {orders.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Ngày đặt</th>
                  <th>Giá trị</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {records.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Package className="mr-2 inline size-4" />
                      {String(order.code ?? '')}
                    </td>
                    <td>{String(order.orderDate ?? '').slice(0, 10)}</td>
                    <td>{Number(order.totalAmount ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>{String(order.status ?? '')}</td>
                    <td>
                      {order.status === 'CONFIRMED' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: order.id, name: 'start-packing' })}
                          type="button"
                        >
                          Bắt đầu đóng
                        </button>
                      ) : null}
                      {order.status === 'PACKING' ? (
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ id: order.id, name: 'ready-to-deliver' })}
                          type="button"
                        >
                          Sẵn sàng giao
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {records.length === 0 ? <p className="empty-state">Không có đơn cần đóng.</p> : null}
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
