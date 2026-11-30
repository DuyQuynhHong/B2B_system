'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

import styles from './my-deliveries.module.css';

type Tab = 'active' | 'history';
type CardKey =
  | 'assigned'
  | 'carrier'
  | 'transporting'
  | 'lastMile'
  | 'failed'
  | 'needed'
  | 'delivered'
  | 'returned'
  | 'cancelled';

const activeStatuses = ['ASSIGNED', 'DELIVERING', 'FAILED'];
const money = new Intl.NumberFormat('vi-VN');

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

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function amount(record: RetailRecord) {
  const value = Number(record.amountDue ?? 0);

  return Number.isFinite(value) ? value : 0;
}

function matchesCard(record: RetailRecord, key: CardKey): boolean {
  switch (key) {
    case 'assigned':
    case 'needed':
      return record.status === 'ASSIGNED';
    case 'transporting':
      return record.status === 'DELIVERING';
    case 'failed':
      return record.status === 'FAILED';
    case 'delivered':
      return record.status === 'DELIVERED';
    case 'cancelled':
      return record.status === 'CANCELLED';
    case 'carrier':
    case 'lastMile':
    case 'returned':
      return false;
  }
}

export default function MyDeliveriesPage() {
  const user = useAuthStore((state) => state.session?.user);
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('active');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState<CardKey | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const deliveries = useQuery({
    queryKey: ['my-deliveries', user?.id],
    queryFn: listMine,
    enabled: Boolean(user?.permissions.includes('deliveries.my')),
  });
  const deliveryAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'start' | 'complete' }) =>
      postResourceAction(`/deliveries/${encodeURIComponent(id)}/${action}`),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-deliveries'] }),
        client.invalidateQueries({ queryKey: ['delivery-tracking'] }),
        client.invalidateQueries({ queryKey: ['orders'] }),
        client.invalidateQueries({ queryKey: ['order-detail'] }),
        client.invalidateQueries({ queryKey: ['order-delivery'] }),
      ]);
    },
  });
  const all = useMemo(() => deliveries.data ?? [], [deliveries.data]);
  const tabRows = all.filter((item) =>
    tab === 'active'
      ? ['ASSIGNED', 'DELIVERING', 'FAILED'].includes(String(item.status))
      : ['DELIVERED', 'FAILED', 'CANCELLED'].includes(String(item.status)),
  );
  const rows = (status ? all : tabRows).filter((item) => {
    const date = String(item.deliveredAt ?? item.createdAt ?? '').slice(0, 10);
    const text =
      `${item.orderCode ?? ''} ${item.code ?? ''} ${item.recipientName ?? ''} ${item.recipientPhone ?? ''} ${item.deliveryAddress ?? ''}`.toLocaleLowerCase(
        'vi',
      );

    return (
      (!from || date >= from) &&
      (!to || date <= to) &&
      (!status || matchesCard(item, status)) &&
      text.includes(search.toLocaleLowerCase('vi'))
    );
  });
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const visible = rows.slice((page - 1) * pageSize, page * pageSize);
  const cards: { key?: CardKey; label: string; value: number | string; color: string }[] =
    tab === 'active'
      ? [
          {
            key: 'assigned',
            label: 'Chờ shipper lấy hàng',
            value: tabRows.filter((item) => matchesCard(item, 'assigned')).length,
            color: 'orange',
          },
          { key: 'carrier', label: 'ĐVVC đã lấy hàng', value: 0, color: '' },
          {
            key: 'transporting',
            label: 'Đang vận chuyển',
            value: tabRows.filter((item) => matchesCard(item, 'transporting')).length,
            color: '',
          },
          { key: 'lastMile', label: 'Đang giao đến người nhận', value: 0, color: 'blue' },
          {
            key: 'failed',
            label: 'Giao hàng thất bại',
            value: tabRows.filter((item) => matchesCard(item, 'failed')).length,
            color: 'red',
          },
          {
            label: 'Còn phải thu',
            value: `${money.format(tabRows.reduce((sum, item) => sum + amount(item), 0))} ₫`,
            color: '',
          },
        ]
      : [
          {
            key: 'needed',
            label: 'Cần giao',
            value: all.filter((item) => matchesCard(item, 'needed')).length,
            color: 'orange',
          },
          {
            key: 'delivered',
            label: 'Đã giao',
            value: tabRows.filter((item) => matchesCard(item, 'delivered')).length,
            color: 'green',
          },
          {
            key: 'failed',
            label: 'Giao không thành',
            value: tabRows.filter((item) => matchesCard(item, 'failed')).length,
            color: 'red',
          },
          { key: 'returned', label: 'Hoàn hàng', value: 0, color: '' },
          {
            key: 'cancelled',
            label: 'Đã hủy',
            value: tabRows.filter((item) => matchesCard(item, 'cancelled')).length,
            color: '',
          },
          { label: 'Đã thu hộ', value: '0 ₫', color: '' },
        ];

  function changeTab(next: Tab) {
    setTab(next);
    setFrom('');
    setTo('');
    setStatus('');
    setSearch('');
    setPage(1);
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đơn giao của tôi">
      <main className={styles.page}>
        <div className={styles.top}>
          <nav aria-label="Đường dẫn" className={styles.breadcrumb}>
            <Link href={appRoutes.dashboard}>Trang chủ</Link>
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
            Đang giao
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
          {cards.map((card) =>
            card.key ? (
              <button
                aria-pressed={status === card.key}
                className={`${styles.card} ${status === card.key ? styles.cardSelected : ''}`}
                key={card.label}
                onClick={() => {
                  setStatus(status === card.key ? '' : card.key!);
                  setPage(1);
                }}
                type="button"
              >
                <span>{card.label}</span>
                <strong className={styles[card.color]}>{card.value}</strong>
              </button>
            ) : (
              <div className={styles.card} key={card.label}>
                <span>{card.label}</span>
                <strong className={styles[card.color]}>{card.value}</strong>
              </div>
            ),
          )}
        </div>
        <div className={styles.filters}>
          <label>
            Ngày {tab === 'active' ? 'hẹn giao' : 'giao'} từ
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
          {tab === 'active' ? (
            <button
              onClick={() => {
                setFrom(localDate(-1));
                setTo(localDate(-1));
                setPage(1);
              }}
              type="button"
            >
              Ngày mai
            </button>
          ) : null}
          <button
            onClick={() => {
              setFrom(localDate(tab === 'active' ? 0 : 7));
              setTo(localDate(tab === 'active' ? -7 : 0));
              setPage(1);
            }}
            type="button"
          >
            {tab === 'active' ? '7 ngày tới' : '7 ngày'}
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
              setStatus(event.target.value as CardKey | '');
              setPage(1);
            }}
            value={status}
          >
            <option value="">Tất cả</option>
            {cards
              .filter((card) => card.key)
              .map((card) => (
                <option key={card.key} value={card.key}>
                  {card.label}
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
        {deliveryAction.isError ? <p role="alert">{deliveryAction.error.message}</p> : null}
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
              {user?.permissions.includes('orders.read') && typeof item.orderId === 'string' ? (
                <Link href={appRoutes.orderDetail(item.orderId)}>
                  {String(item.orderCode ?? item.code)}
                </Link>
              ) : (
                <strong>{String(item.orderCode ?? item.code)}</strong>
              )}
              <span>
                {String(item.recipientName)} · {String(item.recipientPhone)}
              </span>
              <span>{String(item.deliveryAddress)}</span>
              <span>
                {String(item.status)} · {String(item.createdAt).slice(0, 10)}
              </span>
              {tab === 'active' &&
              item.status === 'ASSIGNED' &&
              user?.permissions.includes('deliveries.start') ? (
                <button
                  className="btn"
                  type="button"
                  disabled={
                    deliveryAction.isPending ||
                    !['READY_TO_DELIVER', 'DELIVERING'].includes(String(item.orderStatus))
                  }
                  onClick={() => deliveryAction.mutate({ id: item.id, action: 'start' })}
                >
                  Bắt đầu giao
                </button>
              ) : null}
              {tab === 'active' &&
              item.status === 'DELIVERING' &&
              user?.permissions.includes('deliveries.complete') ? (
                <button
                  className="btn"
                  type="button"
                  disabled={deliveryAction.isPending}
                  onClick={() => deliveryAction.mutate({ id: item.id, action: 'complete' })}
                >
                  Xác nhận đã giao
                </button>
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
              {Math.min(page, totalPages)} / {totalPages}
            </strong>{' '}
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">
              Trước
            </button>{' '}
            <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} type="button">
              Tiếp
            </button>
          </div>
        </footer>
      </main>
    </ProtectedAuthShell>
  );
}
