'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Receipt, Search } from 'lucide-react';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource, postResourceAction } from '@/features/workspace/retail.api';

export default function InvoicesPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const invoices = useQuery({
    queryKey: ['invoices', keyword],
    queryFn: () => listResource('invoices', { keyword, limit: 100 }),
  });
  const orders = useQuery({
    queryKey: ['invoice-orders'],
    queryFn: () => listResource('orders', { limit: 100 }),
  });
  const issue = useMutation({
    mutationFn: (id: string) => postResourceAction(`/invoices/${encodeURIComponent(id)}/issue`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['invoices'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hóa đơn">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Hóa đơn</h1>
            <p>Theo dõi và phát hành hóa đơn từ đơn bán.</p>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm hóa đơn"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã hóa đơn"
                value={keyword}
              />
            </label>
          </div>
          {invoices.isError || issue.isError ? (
            <p className="error-block" role="alert">
              {invoices.error?.message ?? issue.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã hóa đơn</th>
                  <th>Đơn bán</th>
                  <th>Ngày tạo</th>
                  <th>Giá trị</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {invoices.data?.data.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <Receipt className="mr-2 inline size-4" />
                      {String(invoice.invoiceNo ?? '')}
                    </td>
                    <td>
                      {String(
                        orders.data?.data.find((order) => order.id === invoice.orderId)?.code ??
                          '—',
                      )}
                    </td>
                    <td>{String(invoice.invoiceDate ?? '').slice(0, 10)}</td>
                    <td>{Number(invoice.totalAmount ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>{String(invoice.status ?? '')}</td>
                    <td>
                      {invoice.status === 'DRAFT' ? (
                        <button
                          className="btn"
                          disabled={issue.isPending}
                          onClick={() => issue.mutate(invoice.id)}
                          type="button"
                        >
                          Phát hành
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {invoices.data?.data.length === 0 ? (
            <p className="empty-state">Chưa có hóa đơn.</p>
          ) : null}
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
