'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Truck } from 'lucide-react';
import { useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  canAssignDeliveryStatus,
  deliveryShippersQuery,
} from '@/features/workspace/delivery-shippers';
import {
  createResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

import styles from './deliveries.module.css';

type Tab = 'waiting' | 'tracking';
type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'DELIVERING' | 'DELIVERED' | 'FAILED' | 'CANCELLED';

const statuses: { value: DeliveryStatus; label: string }[] = [
  { value: 'PENDING', label: 'Chờ giao' },
  { value: 'ASSIGNED', label: 'Đã phân công' },
  { value: 'DELIVERING', label: 'Đang giao' },
  { value: 'DELIVERED', label: 'Đã giao' },
  { value: 'FAILED', label: 'Giao thất bại' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const moneyFormat = new Intl.NumberFormat('vi-VN');

async function listAll(resource: string, query: Record<string, string | number> = {}) {
  const first = await listResource(resource, { ...query, page: 1, limit: 100 });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) =>
      listResource(resource, { ...query, page: index + 2, limit: 100 }),
    ),
  );

  return [first, ...rest].flatMap((page) => page.data);
}

function records(value: unknown): RetailRecord[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)) {
    return (value as { data: RetailRecord[] }).data;
  }

  return [];
}

function displayDate(value: unknown) {
  if (!value) {
    return '—';
  }

  const date = new Date(String(value));

  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

export default function DeliveriesPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const canAssign = user?.permissions.includes('deliveries.assign') ?? false;
  const [tab, setTab] = useState<Tab>('waiting');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<RetailRecord | null>(null);
  const [assignee, setAssignee] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ recipientName: '', recipientPhone: '', deliveryAddress: '' });

  const orders = useQuery({
    queryKey: ['delivery-orders'],
    queryFn: () => listAll('orders'),
  });
  const deliveries = useQuery({
    queryKey: ['delivery-tracking', user?.id],
    queryFn: () => listAll('deliveries'),
  });
  const customers = useQuery({
    queryKey: ['lookup', 'customers'],
    queryFn: () => listAll('customers'),
    enabled: tab === 'waiting' || (deliveries.data?.length ?? 0) > 0,
  });
  const branches = useQuery({
    queryKey: ['lookup', 'branches'],
    queryFn: () => listAll('branches'),
    enabled: tab === 'waiting',
  });

  const customerRecords = records(customers.data);
  const orderRecords = records(orders.data);
  const branchRecords = records(branches.data);
  const deliveryRecords = records(deliveries.data);
  const customerMap = new Map(customerRecords.map((customer) => [customer.id, customer]));
  const orderMap = new Map(orderRecords.map((order) => [order.id, order]));
  const branchMap = new Map(branchRecords.map((branch) => [branch.id, branch]));
  const deliveredOrderIds = new Set(deliveryRecords.map((delivery) => delivery.orderId));
  const waiting = orderRecords.filter(
    (order) =>
      order.channel === 'DELIVERY' &&
      order.status === 'READY_TO_DELIVER' &&
      !deliveredOrderIds.has(order.id),
  );
  const tracking = deliveryRecords.filter((delivery) => {
    const order = orderMap.get(String(delivery.orderId ?? ''));
    const searchText = `${order?.code ?? ''} ${delivery.code ?? ''} ${delivery.recipientName ?? ''}`;
    const createdAt = String(delivery.createdAt ?? '').slice(0, 10);

    return (
      searchText.toLocaleLowerCase('vi').includes(keyword.toLocaleLowerCase('vi')) &&
      (!status || delivery.status === status) &&
      (!from || createdAt >= from) &&
      (!to || createdAt <= to)
    );
  });

  const create = useMutation({
    meta: { successMessage: 'Đã tạo phiếu giao hàng.' },
    mutationFn: () =>
      createResource('deliveries', {
        orderId: selectedOrder!.id,
        recipientName: form.recipientName.trim(),
        recipientPhone: form.recipientPhone.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
      }),
    onSuccess: async () => {
      setSelectedOrder(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['delivery-orders'] }),
        client.invalidateQueries({ queryKey: ['delivery-tracking'] }),
      ]);
    },
  });
  const action = useMutation({
    meta: { successMessage: 'Đã cập nhật phiếu giao hàng.' },
    mutationFn: ({ id, name, body }: { id: string; name: string; body?: unknown }) =>
      postResourceAction(`/deliveries/${encodeURIComponent(id)}/${name}`, body),
    onSuccess: async (_data, variables) => {
      if (variables.name === 'assign') {
        setAssignee((previous) => ({ ...previous, [variables.id]: '' }));
      }

      await client.invalidateQueries({ queryKey: ['delivery-tracking'] });
    },
  });

  function openCreate(order: RetailRecord) {
    const customer = customerMap.get(String(order.customerId ?? ''));

    setForm({
      recipientName: String(customer?.name ?? ''),
      recipientPhone: String(customer?.phone ?? ''),
      deliveryAddress: String(customer?.address ?? ''),
    });
    setSelectedOrder(order);
  }

  async function reload() {
    await Promise.all([
      deliveries.refetch(),
      ...(tab === 'waiting' ? [orders.refetch(), customers.refetch(), branches.refetch()] : []),
      ...(tab === 'tracking' && canAssign
        ? [client.invalidateQueries({ queryKey: ['delivery-shippers', user?.id] })]
        : []),
    ]);
  }

  const total = tab === 'waiting' ? waiting.length : tracking.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const firstRow = (currentPage - 1) * pageSize;
  const visibleTracking = tab === 'tracking' ? tracking.slice(firstRow, firstRow + pageSize) : [];
  const assignable = canAssign
    ? visibleTracking.filter((delivery) => canAssignDeliveryStatus(delivery.status))
    : [];
  const shipperQueries = useQueries({
    queries: assignable.map((delivery) => deliveryShippersQuery(delivery.id, user?.id)),
  });
  const shipperQueriesByDelivery = new Map(
    assignable.map((delivery, index) => [delivery.id, shipperQueries[index]]),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Giao hàng">
      <div className={`catalog-list ikiot-inner-page staffs-page ${styles.page}`}>
        <CatalogListHeading
          title="Giao hàng"
          section="Vận hành"
          description="Giao đơn đã đóng gói cho shipper và theo dõi từng lần giao"
          actions={
            <button
              className="btn"
              disabled={deliveries.isFetching || orders.isFetching}
              onClick={() => void reload()}
              type="button"
            >
              Tải lại
            </button>
          }
        />

        <div aria-label="Chế độ xem giao hàng" className={styles.tabs} role="tablist">
          <button
            aria-selected={tab === 'waiting'}
            className={tab === 'waiting' ? styles.activeTab : ''}
            onClick={() => {
              setTab('waiting');
              setPage(1);
            }}
            role="tab"
            type="button"
          >
            Chờ vận chuyển
          </button>
          <button
            aria-selected={tab === 'tracking'}
            className={tab === 'tracking' ? styles.activeTab : ''}
            onClick={() => {
              setTab('tracking');
              setPage(1);
            }}
            role="tab"
            type="button"
          >
            Theo dõi đơn hàng
          </button>
        </div>

        {tab === 'tracking' ? (
          <form
            className={`catalog-list-filters ${styles.filters}`}
            onSubmit={(event) => {
              event.preventDefault();
              setKeyword(searchInput.trim());
              setPage(1);
            }}
          >
            <label className={`catalog-list-search ${styles.search}`}>
              <Search size={17} />
              <input
                aria-label="Tìm đơn giao"
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Mã đơn, mã vận đơn, người nhận..."
                value={searchInput}
              />
            </label>
            <button className={`btn ${styles.filterButton}`} type="submit">
              Tìm
            </button>
            <select
              aria-label="Trạng thái giao hàng"
              className={styles.select}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              value={status}
            >
              <option value="">Mọi trạng thái</option>
              {statuses.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <input
              aria-label="Từ ngày"
              className={styles.date}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              type="date"
              value={from}
            />
            <span>–</span>
            <input
              aria-label="Đến ngày"
              className={styles.date}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              type="date"
              value={to}
            />
          </form>
        ) : null}

        {orders.isError && tab === 'waiting' ? (
          <p className="error-block" role="alert">
            {orders.error.message}
          </p>
        ) : null}
        {deliveries.isError ? (
          <p className="error-block" role="alert">
            {deliveries.error.message}
          </p>
        ) : null}
        {action.isError ? (
          <p className="error-block" role="alert">
            {action.error.message}
          </p>
        ) : null}

        <div className={`catalog-list-table-wrap ${styles.tableWrap}`}>
          <table className={`catalog-list-table ${styles.table}`}>
            <thead>
              {tab === 'waiting' ? (
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Người nhận / địa chỉ</th>
                  <th>Chi nhánh</th>
                  <th>Ngày tạo</th>
                </tr>
              ) : (
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Shipper</th>
                  <th>Trạng thái</th>
                  <th>Còn phải thu</th>
                  <th>Ngày tạo</th>
                </tr>
              )}
            </thead>
            <tbody>
              {tab === 'waiting'
                ? waiting.slice(firstRow, firstRow + pageSize).map((order) => {
                    const customer = customerMap.get(String(order.customerId ?? ''));
                    const branch = branchMap.get(String(order.branchId ?? ''));

                    return (
                      <tr key={order.id}>
                        <td>
                          <strong>{String(order.code ?? '—')}</strong>
                          <button
                            className={styles.rowAction}
                            onClick={() => openCreate(order)}
                            type="button"
                          >
                            Tạo lần giao
                          </button>
                        </td>
                        <td>{String(customer?.name ?? '—')}</td>
                        <td>
                          {String(customer?.name ?? '—')} / {String(customer?.address ?? '—')}
                        </td>
                        <td>{String(branch?.name ?? '—')}</td>
                        <td>{displayDate(order.createdAt)}</td>
                      </tr>
                    );
                  })
                : visibleTracking.map((delivery) => {
                    const order = orderMap.get(String(delivery.orderId ?? ''));
                    const customer = customerMap.get(String(order?.customerId ?? ''));
                    const shippers = shipperQueriesByDelivery.get(delivery.id);
                    const options = shippers?.data ?? [];
                    const selected = options.find(
                      (shipper) => shipper.id === assignee[delivery.id],
                    );
                    const deliveryStatus =
                      statuses.find((item) => item.value === delivery.status)?.label ??
                      String(delivery.status);

                    return (
                      <tr key={delivery.id}>
                        <td>
                          <strong>{String(order?.code ?? delivery.code ?? '—')}</strong>
                        </td>
                        <td>{String(customer?.name ?? delivery.recipientName ?? '—')}</td>
                        <td>{String(delivery.shipperName ?? '—')}</td>
                        <td>
                          {deliveryStatus}
                          {shippers ? (
                            <span className={styles.actionInline}>
                              <select
                                aria-label={`Chọn shipper cho ${String(delivery.code)}`}
                                disabled={!shippers.isSuccess || options.length === 0}
                                onChange={(event) =>
                                  setAssignee((previous) => ({
                                    ...previous,
                                    [delivery.id]: event.target.value,
                                  }))
                                }
                                value={selected?.id ?? ''}
                              >
                                <option value="">
                                  {shippers.isPending
                                    ? 'Đang tải shipper…'
                                    : shippers.isError
                                      ? 'Lỗi tải shipper'
                                      : options.length
                                        ? 'Chọn shipper'
                                        : 'Chưa có shipper phù hợp'}
                                </option>
                                {options.map((shipper) => (
                                  <option key={shipper.id} value={shipper.id}>
                                    {shipper.fullName}
                                  </option>
                                ))}
                              </select>
                              <button
                                disabled={
                                  !shippers.isSuccess ||
                                  !selected ||
                                  (delivery.status === 'ASSIGNED' &&
                                    selected.id === delivery.assignedTo) ||
                                  action.isPending
                                }
                                onClick={() =>
                                  action.mutate({
                                    id: delivery.id,
                                    name: 'assign',
                                    body: { assignedTo: selected?.id },
                                  })
                                }
                                type="button"
                              >
                                {delivery.assignedTo ? 'Đổi shipper' : 'Gán'}
                              </button>
                              {shippers.isError ? (
                                <button type="button" onClick={() => void shippers.refetch()}>
                                  Thử lại
                                </button>
                              ) : null}
                            </span>
                          ) : null}
                          {delivery.status === 'ASSIGNED' ? (
                            <button
                              className={styles.rowAction}
                              disabled={action.isPending}
                              onClick={() => action.mutate({ id: delivery.id, name: 'start' })}
                              type="button"
                            >
                              Bắt đầu
                            </button>
                          ) : null}
                          {delivery.status === 'DELIVERING' ? (
                            <button
                              className={styles.rowAction}
                              disabled={action.isPending}
                              onClick={() => action.mutate({ id: delivery.id, name: 'complete' })}
                              type="button"
                            >
                              Hoàn tất
                            </button>
                          ) : null}
                        </td>
                        <td>
                          {delivery.amountDue == null
                            ? '—'
                            : moneyFormat.format(Number(delivery.amountDue))}
                        </td>
                        <td>{displayDate(delivery.createdAt)}</td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
          {(tab === 'waiting' && orders.isPending) ||
          (tab === 'tracking' && deliveries.isPending) ? (
            <p className={styles.loading} role="status">
              Đang tải đơn giao hàng...
            </p>
          ) : null}
          {(tab === 'waiting' &&
            orders.isSuccess &&
            deliveries.isSuccess &&
            waiting.length === 0) ||
          (tab === 'tracking' && deliveries.isSuccess && tracking.length === 0) ? (
            <div className={styles.empty} role="status">
              <Truck size={44} strokeWidth={1.8} />
              <strong>Không có đơn giao hàng</strong>
              <span>Đơn đã đóng gói và các lần giao sẽ hiện ở đây</span>
            </div>
          ) : null}
        </div>
        <PaginationFooter
          isLoading={orders.isFetching || deliveries.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={currentPage}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={total}
          totalLabel="đơn giao hàng"
          totalPages={totalPages}
        />
      </div>

      <Modal
        onClose={() => setSelectedOrder(null)}
        open={selectedOrder !== null}
        title="Tạo đơn giao hàng"
      >
        <div className="form-grid">
          <div className="field">
            <label>Đơn bán</label>
            <input className="input" readOnly value={String(selectedOrder?.code ?? '')} />
          </div>
          <div className="field">
            <label>Người nhận</label>
            <input
              className="input"
              onChange={(event) => setForm({ ...form, recipientName: event.target.value })}
              value={form.recipientName}
            />
          </div>
          <div className="field">
            <label>Số điện thoại</label>
            <input
              className="input"
              onChange={(event) => setForm({ ...form, recipientPhone: event.target.value })}
              value={form.recipientPhone}
            />
          </div>
          <div className="field">
            <label>Địa chỉ</label>
            <input
              className="input"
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
          <button className="btn" onClick={() => setSelectedOrder(null)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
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
