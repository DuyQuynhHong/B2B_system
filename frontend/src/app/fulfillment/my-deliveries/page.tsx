'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { notify } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';
import { signInDestination } from '@/features/workspace/managed-workspace';
import { isSalesStaff, isWarehouseStaff } from '@/features/workspace/staff-navigation';

import styles from './my-deliveries.module.css';

type Tab = 'active' | 'history';
const statusLabels = {
  ASSIGNED: 'Chờ nhận hàng',
  DELIVERING: 'Đang giao',
  FAILED: 'Giao thất bại',
  DELIVERED: 'Giao thành công',
  CANCELLED: 'Đã hủy giao',
};

type DeliveryStatus = keyof typeof statusLabels;
type Outcome = { item: RetailRecord; action: 'complete' | 'fail' };
type DeliveryAction = { id: string } & (
  { action: 'start' | 'complete' } | { action: 'fail'; reason: string }
);

const activeStatuses: DeliveryStatus[] = ['ASSIGNED', 'DELIVERING'];
const historyStatuses: DeliveryStatus[] = ['DELIVERED', 'FAILED', 'CANCELLED'];
const money = new Intl.NumberFormat('vi-VN');
const deliveryDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

async function listMine() {
  const first = await listResource('deliveries/my', { page: 1, limit: 100 });
  const pages = await Promise.all(
    Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) =>
      listResource('deliveries/my', { page: index + 2, limit: 100 }),
    ),
  );

  return [first, ...pages].flatMap((page) => page.data ?? []);
}

function localDate(daysAgo: number) {
  const date = new Date();

  date.setDate(date.getDate() - daysAgo);

  return deliveryDate.format(date);
}

function amount(record: RetailRecord) {
  const value = Number(record.amountDue ?? 0);

  return Number.isFinite(value) ? value : 0;
}

export default function MyDeliveriesPage() {
  const user = useAuthStore((state) => state.session?.user);
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('active');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState<DeliveryStatus | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [outcome, setOutcome] = useState<Outcome>();
  const [reason, setReason] = useState('');
  const deliveries = useQuery({
    queryKey: ['my-deliveries', user?.id],
    queryFn: listMine,
    enabled: Boolean(user?.permissions.includes('deliveries.my')),
  });
  const deliveryAction = useMutation({
    mutationFn: (request: DeliveryAction) =>
      postResourceAction(
        `/deliveries/${encodeURIComponent(request.id)}/${request.action}`,
        request.action === 'fail' ? { reason: request.reason } : undefined,
      ),
    onSuccess: async (_, { action }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-deliveries'] }),
        client.invalidateQueries({ queryKey: ['delivery-tracking'] }),
        client.invalidateQueries({ queryKey: ['orders'] }),
        client.invalidateQueries({ queryKey: ['order-detail'] }),
        client.invalidateQueries({ queryKey: ['order-delivery'] }),
      ]);

      if (action === 'start') {
        setStatus('');
        notify('Đã bắt đầu giao hàng');

        return;
      }

      setOutcome(undefined);
      setReason('');
      changeTab('history');
      setStatus(action === 'fail' ? 'FAILED' : 'DELIVERED');
      notify(action === 'fail' ? 'Đã lưu lý do giao thất bại' : 'Đã xác nhận giao hàng thành công');
    },
  });
  const all = useMemo(() => deliveries.data ?? [], [deliveries.data]);
  const availableStatuses = tab === 'active' ? activeStatuses : historyStatuses;
  const tabRows = all.filter((item) => availableStatuses.includes(item.status as DeliveryStatus));
  const rows = tabRows.filter((item) => {
    const timestamp =
      tab === 'history'
        ? (item.deliveredAt ?? item.updatedAt ?? item.createdAt)
        : (item.startedAt ?? item.assignedAt ?? item.createdAt);
    const date = typeof timestamp === 'string' ? deliveryDate.format(new Date(timestamp)) : '';
    const text =
      `${item.orderCode ?? ''} ${item.code ?? ''} ${item.recipientName ?? ''} ${item.recipientPhone ?? ''} ${item.deliveryAddress ?? ''}`.toLocaleLowerCase(
        'vi',
      );

    return (
      (!from || date >= from) &&
      (!to || date <= to) &&
      (!status || item.status === status) &&
      text.includes(search.toLocaleLowerCase('vi'))
    );
  });
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function changeTab(next: Tab) {
    setTab(next);
    setFrom('');
    setTo('');
    setStatus('');
    setSearch('');
    setPage(1);
  }

  function showOutcome(item: RetailRecord, action: Outcome['action']) {
    deliveryAction.reset();
    setReason('');
    setOutcome({ item, action });
  }

  function closeOutcome() {
    deliveryAction.reset();
    setOutcome(undefined);
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đơn giao của tôi">
      <main className={styles.page}>
        <div className={styles.top}>
          <nav aria-label="Đường dẫn" className={styles.breadcrumb}>
            <Link href={user ? signInDestination(user) : appRoutes.dashboard}>Trang chủ</Link>
            <ChevronRight size={14} />
            <span>Đơn giao của tôi</span>
          </nav>
          <button className={styles.reload} onClick={() => void deliveries.refetch()} type="button">
            Tải lại
          </button>
        </div>
        <h1>Đơn giao của tôi</h1>
        <p className={styles.subtitle}>Các đơn bạn đang giao, kèm số tiền còn phải thu.</p>
        <div className={styles.tabs}>
          <button
            className={tab === 'active' ? styles.selected : ''}
            onClick={() => changeTab('active')}
            type="button"
          >
            Cần xử lý
          </button>
          <button
            className={tab === 'history' ? styles.selected : ''}
            onClick={() => changeTab('history')}
            type="button"
          >
            Lịch sử giao
          </button>
        </div>
        <div className={styles.cards}>
          {availableStatuses.map((key) => (
            <button
              aria-pressed={status === key}
              className={`${styles.card} ${status === key ? styles.cardSelected : ''}`}
              key={key}
              onClick={() => {
                setStatus(status === key ? '' : key);
                setPage(1);
              }}
              type="button"
            >
              <span>{statusLabels[key]}</span>
              <strong>{tabRows.filter((item) => item.status === key).length}</strong>
            </button>
          ))}
          {tab === 'active' ? (
            <div className={styles.card}>
              <span>Còn phải thu</span>
              <strong>
                {money.format(tabRows.reduce((sum, item) => sum + amount(item), 0))} ₫
              </strong>
            </div>
          ) : null}
        </div>
        <div className={styles.filters}>
          <label>
            Ngày {tab === 'active' ? 'nhận hoặc bắt đầu giao' : 'cập nhật kết quả'} từ
            <input
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              type="date"
              value={from}
            />
          </label>
          <label>
            đến
            <input
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              type="date"
              value={to}
            />
          </label>
          <button
            onClick={() => {
              setFrom(localDate(0));
              setTo(localDate(0));
              setPage(1);
            }}
            type="button"
          >
            Hôm nay
          </button>
          <button
            onClick={() => {
              setFrom(localDate(6));
              setTo(localDate(0));
              setPage(1);
            }}
            type="button"
          >
            7 ngày
          </button>
          {tab === 'history' ? (
            <button
              onClick={() => {
                setFrom(localDate(30));
                setTo(localDate(0));
                setPage(1);
              }}
              type="button"
            >
              30 ngày
            </button>
          ) : null}
          <select
            aria-label="Trạng thái"
            onChange={(event) => {
              setStatus(event.target.value as DeliveryStatus | '');
              setPage(1);
            }}
            value={status}
          >
            <option value="">Tất cả</option>
            {availableStatuses.map((key) => (
              <option key={key} value={key}>
                {statusLabels[key]}
              </option>
            ))}
          </select>
          <input
            aria-label="Tìm đơn giao"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm mã đơn, tên, SĐT, địa chỉ..."
            value={search}
          />
        </div>
        {deliveries.isError ? <p role="alert">{deliveries.error.message}</p> : null}
        {deliveryAction.isError && !outcome ? (
          <p className="error-block" role="alert">
            {deliveryAction.error.message}
          </p>
        ) : null}
        {deliveries.isPending ? <p className={styles.message}>Đang tải đơn giao...</p> : null}
        {deliveries.isSuccess && visible.length === 0 ? (
          <p className={styles.message}>
            {tab === 'active'
              ? 'Bạn không có đơn nào cần giao'
              : 'Không có đơn nào trong khoảng này'}
          </p>
        ) : null}
        <div className={styles.list}>
          {visible.map((item) => (
            <article className={styles.delivery} key={item.id}>
              {user?.permissions.includes('orders.read') &&
              !isSalesStaff(user) &&
              !isWarehouseStaff(user) &&
              typeof item.orderId === 'string' ? (
                <Link href={appRoutes.orderDetail(item.orderId)}>
                  {String(item.orderCode ?? item.code)}
                </Link>
              ) : (
                <strong>{String(item.orderCode ?? item.code)}</strong>
              )}
              <span>
                {String(item.recipientName)} ·{' '}
                <a href={`tel:${String(item.recipientPhone)}`}>{String(item.recipientPhone)}</a>
              </span>
              <span>{String(item.deliveryAddress)}</span>
              <strong>{statusLabels[item.status as DeliveryStatus]}</strong>
              {item.status === 'FAILED' && typeof item.failureReason === 'string' ? (
                <p className="basis-full break-words">Lý do giao thất bại: {item.failureReason}</p>
              ) : null}
              {tab === 'active' ? (
                <p className="basis-full">Còn phải thu: {money.format(amount(item))} ₫</p>
              ) : null}
              {item.status === 'ASSIGNED' ? (
                ['READY_TO_DELIVER', 'DELIVERING'].includes(String(item.orderStatus)) ? (
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={deliveryAction.isPending}
                    onClick={() => deliveryAction.mutate({ id: item.id, action: 'start' })}
                  >
                    Bắt đầu giao
                  </button>
                ) : (
                  <p className="basis-full text-muted">Chờ cửa hàng xác nhận hàng sẵn sàng giao.</p>
                )
              ) : null}
              {item.status === 'DELIVERING' ? (
                <div className="flex basis-full flex-wrap gap-2">
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={deliveryAction.isPending}
                    onClick={() => showOutcome(item, 'complete')}
                  >
                    Giao thành công
                  </button>
                  <button
                    className="btn"
                    type="button"
                    disabled={deliveryAction.isPending}
                    onClick={() => showOutcome(item, 'fail')}
                  >
                    Báo giao thất bại
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
        <footer className={styles.footer}>
          <label>
            Hiển thị{' '}
            <select
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              value={pageSize}
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </label>
          <span>{rows.length ? `${rows.length} đơn` : 'Không có đơn'}</span>
          <div>
            Trang{' '}
            <strong>
              {currentPage} / {totalPages}
            </strong>{' '}
            <button
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              type="button"
            >
              Trước
            </button>{' '}
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
              type="button"
            >
              Tiếp
            </button>
          </div>
        </footer>
        {outcome ? (
          <Modal
            open
            title={outcome.action === 'fail' ? 'Báo giao thất bại' : 'Xác nhận giao thành công'}
            description={`Đơn ${String(outcome.item.orderCode ?? outcome.item.code)}`}
            closeDisabled={deliveryAction.isPending}
            onClose={closeOutcome}
            footer={
              <>
                <button
                  type="button"
                  className="btn"
                  disabled={deliveryAction.isPending}
                  onClick={closeOutcome}
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  className={outcome.action === 'fail' ? 'btn btn-danger' : 'btn btn-primary'}
                  form="record-delivery-outcome"
                  disabled={
                    deliveryAction.isPending || (outcome.action === 'fail' && !reason.trim())
                  }
                >
                  {outcome.action === 'fail' ? 'Lưu kết quả' : 'Xác nhận đã giao'}
                </button>
              </>
            }
          >
            <form
              id="record-delivery-outcome"
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();

                if (deliveryAction.isPending) {
                  return;
                }

                if (outcome.action === 'complete') {
                  deliveryAction.mutate({ id: outcome.item.id, action: 'complete' });
                } else if (reason.trim()) {
                  deliveryAction.mutate({
                    id: outcome.item.id,
                    action: 'fail',
                    reason: reason.trim(),
                  });
                }
              }}
            >
              {outcome.action === 'fail' ? (
                <label className="grid gap-2">
                  Lý do giao thất bại
                  <textarea
                    className="w-full rounded-lg border bg-surface p-3"
                    data-modal-autofocus
                    disabled={deliveryAction.isPending}
                    maxLength={2000}
                    required
                    rows={3}
                    placeholder="Ví dụ: khách hẹn giao lại vào ngày mai"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              ) : (
                <p>
                  Xác nhận khi khách đã nhận hàng.
                  {amount(outcome.item) > 0
                    ? ` Đơn còn phải thu ${money.format(amount(outcome.item))} ₫. Cửa hàng ghi nhận thanh toán riêng.`
                    : ''}
                </p>
              )}
              {deliveryAction.isError ? (
                <p className="error-block" role="alert">
                  {deliveryAction.error.message}
                </p>
              ) : null}
            </form>
          </Modal>
        ) : null}
      </main>
    </ProtectedAuthShell>
  );
}
