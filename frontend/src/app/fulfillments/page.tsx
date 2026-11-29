'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

import './fulfillments.css';

type OrderDetail = RetailRecord & { items?: Array<{ id: string; productId?: string }> };

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function displayName(record?: RetailRecord): string {
  return String(record?.fullName ?? record?.name ?? record?.code ?? '—');
}

export default function FulfillmentsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);

  const orders = useQuery({
    queryKey: ['fulfillment-orders', page, pageSize, keyword],
    queryFn: () =>
      listResource('orders', {
        page,
        limit: pageSize,
        keyword: keyword.trim(),
        status: 'CONFIRMED',
        sort: 'createdAt',
        direction: 'desc',
      }),
  });
  const customers = useQuery({
    queryKey: ['lookup', 'customers'],
    queryFn: () => listResource('customers', { limit: 100 }),
  });
  const branches = useQuery({
    queryKey: ['lookup', 'branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const records = orders.data?.data ?? [];
  const details = useQueries({
    queries: records.map((order) => ({
      queryKey: ['order-detail', order.id],
      queryFn: () => getResource<OrderDetail>(`/orders/${encodeURIComponent(order.id)}`),
    })),
  });
  const customerMap = new Map(
    (customers.data?.data ?? []).map((customer) => [customer.id, customer]),
  );
  const branchMap = new Map((branches.data?.data ?? []).map((branch) => [branch.id, branch]));

  const packing = useMutation({
    meta: { successMessage: 'Đã chuyển đơn sang đóng gói.' },
    mutationFn: (id: string) => postResourceAction(`/orders/${encodeURIComponent(id)}/pack`, {}),
    onMutate: (id) => setPendingOrderId(id),
    onSettled: () => setPendingOrderId(null),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fulfillment-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đóng hàng">
      <div className="catalog-list ikiot-inner-page staffs-page fulfillments-page">
        <CatalogListHeading
          section="Vận hành"
          title="Đóng đơn"
          description="Đơn đã xác nhận, chờ đóng gói"
          actions={
            <button
              className="btn"
              type="button"
              onClick={() => void orders.refetch()}
              disabled={orders.isFetching}
            >
              Tải lại
            </button>
          }
        />

        <div className="catalog-list-filters">
          <label className="ikiot-search catalog-list-search">
            <Search className="size-4" aria-hidden="true" />
            <input
              aria-label="Tìm mã đơn hoặc khách hàng"
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã đơn, khách hàng..."
              value={keyword}
            />
          </label>
        </div>

        {orders.isError || customers.isError || branches.isError || packing.isError ? (
          <p className="error-block" role="alert">
            {orders.error?.message ??
              customers.error?.message ??
              branches.error?.message ??
              packing.error?.message}
          </p>
        ) : null}

        <div className="catalog-list-table-wrap fulfillments-table-wrap">
          <table className="catalog-list-table fulfillments-table">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Khách hàng</th>
                <th>Chi nhánh</th>
                <th className="fulfillments-count">Số loại sản phẩm</th>
                <th>Ngày tạo</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {records.map((order, index) => {
                const customer = customerMap.get(String(order.customerId ?? ''));
                const branch = branchMap.get(String(order.branchId ?? ''));
                const createdAt = new Date(String(order.createdAt ?? ''));
                const detail = details[index]?.data;

                return (
                  <tr key={order.id}>
                    <td>{String(order.code ?? '—')}</td>
                    <td>
                      <span>{displayName(customer)}</span>
                      <small>{String(customer?.phone ?? '')}</small>
                    </td>
                    <td>{displayName(branch)}</td>
                    <td className="fulfillments-count">
                      {detail?.items
                        ? new Set(detail.items.map((item) => item.productId ?? item.id)).size
                        : '—'}
                    </td>
                    <td>
                      {Number.isNaN(createdAt.getTime()) ? '—' : dateFormat.format(createdAt)}
                    </td>
                    <td className="fulfillments-action">
                      <button
                        className="btn btn-primary"
                        disabled={packing.isPending}
                        onClick={() => packing.mutate(order.id)}
                        type="button"
                      >
                        {pendingOrderId === order.id ? 'Đang đóng...' : 'Đóng hàng'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {orders.isPending ? (
            <p className="fulfillments-state" role="status">
              Đang tải đơn hàng...
            </p>
          ) : null}
          {!orders.isPending && records.length === 0 ? (
            <p className="fulfillments-state">Không có đơn chờ đóng gói.</p>
          ) : null}
        </div>

        <PaginationFooter
          ariaLabel="Phân trang đơn chờ đóng gói"
          isLoading={orders.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={orders.data?.meta.total ?? 0}
          totalLabel="đơn"
          totalPages={orders.data?.meta.totalPages ?? 1}
        />
      </div>
    </ProtectedAuthShell>
  );
}
