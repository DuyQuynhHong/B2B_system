'use client';

import {
  ArrowDownToLine,
  ArrowUpRight,
  Box,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  FileBarChart,
  Flame,
  Package,
  Plus,
  Settings2,
  ShoppingCart,
  Store,
  Tags,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes } from '@/lib/routes';

import { ReportDateFilter } from '../reports/report-date-filter';
import {
  businessDate,
  displayDate,
  displayRange,
  getReportPreset,
  type DateRange,
  type ReportDateSelection,
} from '../reports/report-dates';
import { QueryStatus, useDashboardQuery } from '@/features/workspace/dashboard.queries';
import { DashboardRevenue } from './dashboard-revenue';

const metrics = [
  { icon: CircleDollarSign, label: 'Doanh thu thuần', tone: 'orange', key: 'netRevenue' },
  { icon: ClipboardList, label: 'Đơn hoàn thành', tone: 'blue', key: 'completedOrders' },
  { icon: ShoppingCart, label: 'Giá trị đơn trung bình', tone: 'purple', key: 'averageOrderValue' },
  { icon: ArrowUpRight, label: 'Lợi nhuận gộp', tone: 'green', key: 'grossProfit' },
] as const;

const quickActions = [
  {
    icon: Plus,
    label: 'Tạo đơn hàng',
    tone: 'orange',
    href: appRoutes.createOrder,
    permission: 'orders.write',
  },
  {
    icon: Package,
    label: 'Sản phẩm',
    tone: 'purple',
    href: appRoutes.productsList,
    permission: 'products.read',
  },
  {
    icon: ArrowDownToLine,
    label: 'Nhập hàng',
    tone: 'green',
    href: appRoutes.createImportOrder,
    permission: 'purchases.write',
  },
  {
    icon: Tags,
    label: 'Khuyến mãi',
    tone: 'red',
    href: appRoutes.promotions,
    permission: 'promotions.read',
  },
  {
    icon: FileBarChart,
    label: 'Báo cáo',
    tone: 'blue',
    href: appRoutes.reports,
    permission: 'reports.sales',
  },
  {
    icon: Settings2,
    label: 'Cài đặt cửa hàng',
    tone: 'gray',
    href: appRoutes.storeConfiguration,
    permission: 'settings.read',
  },
];

const presets = [
  { title: 'Hôm nay', preset: 'today' },
  { title: '7 ngày', preset: '7 ngày qua' },
  { title: '30 ngày', preset: '30 ngày qua' },
  { title: 'Tháng này', preset: 'Tháng này' },
] as const;

const productTabs = [
  { id: 'fast', title: 'Bán chạy' },
  { id: 'revenue', title: 'Doanh thu' },
  { id: 'slow', title: 'Bán chậm' },
] as const;

const orderStatuses: Record<string, string> = {
  DRAFT: 'Đơn nháp',
  CONFIRMED: 'Đã xác nhận',
  PACKING: 'Đang đóng gói',
  READY_TO_DELIVER: 'Chờ giao hàng',
  DELIVERING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

interface Overview {
  completedOrders: number;
  returnedOrders: number;
  netRevenue: string;
  averageOrderValue: string;
  grossProfit?: string;
}

interface OrderStatus {
  status: string;
  count: number;
}

interface RecentOrder {
  id: string;
  code: string;
  createdAt: string;
  status: string;
  totalAmount: string;
}

interface RankingRow {
  productId?: string;
  code: string;
  name: string;
  quantity: string;
  revenue?: string;
}

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });
const quantity = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const orderDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function todayRange(): DateRange {
  const today = businessDate.format(new Date());

  return { from: today, to: today };
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.session?.user);
  const permissions = user?.permissions ?? [];
  const [selection, setSelection] = useState<ReportDateSelection>(todayRange);
  const [period, setPeriod] = useState<(typeof presets)[number]['preset'] | 'custom'>('today');
  const [showRecentOrders, setShowRecentOrders] = useState(false);
  const range = { from: selection.from, to: selection.to };
  const overview = useDashboardQuery<Overview>('dashboard/overview', range);
  const statuses = useDashboardQuery<OrderStatus[]>('dashboard/order-status', range);
  const alerts = useDashboardQuery<{ lowStock: unknown[]; outOfStock: unknown[] }>(
    'dashboard/inventory-alerts',
  );
  const showOverview = permissions.includes('dashboard.overview');
  const showStatuses = permissions.includes('dashboard.order-status');
  const showAlerts = permissions.includes('dashboard.inventory-alerts');
  const showRevenue = permissions.includes('dashboard.revenue');
  const showRecent = permissions.includes('dashboard.recent-orders');
  const showProducts =
    permissions.includes('dashboard.products') || permissions.includes('reports.products');
  const recentActive = showRecent && (showRecentOrders || !showRevenue);
  const actions = quickActions.filter(({ permission }) => permissions.includes(permission));

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tổng quan">
      <div className="ikiot-dashboard-page">
        <div className="ikiot-dashboard-heading">
          <div>
            <h1>Chào {user?.fullName ?? 'bạn'}!</h1>
            <p>
              {displayDate(businessDate.format(new Date()))} · Tình hình kinh doanh của cửa hàng
              bạn.
            </p>
          </div>
          {showOverview || showRevenue || showRecent || showStatuses || showProducts ? (
            <div aria-label="Kỳ tổng quan" className="ikiot-date-filter" role="group">
              {presets.map(({ title, preset }) => (
                <button
                  aria-pressed={period === preset}
                  className={period === preset ? 'is-active' : undefined}
                  key={preset}
                  onClick={() => {
                    setPeriod(preset);
                    setSelection(preset === 'today' ? todayRange() : getReportPreset(preset));
                  }}
                  type="button"
                >
                  {title}
                </button>
              ))}
              <div
                className={
                  period === 'custom' ? 'ikiot-custom-period is-active' : 'ikiot-custom-period'
                }
              >
                <ReportDateFilter
                  onApply={(selection) => {
                    setPeriod('custom');
                    setSelection(selection);
                  }}
                  triggerLabel={period === 'custom' ? displayRange(range) : 'Tùy chỉnh'}
                  value={selection}
                />
              </div>
            </div>
          ) : null}
        </div>

        {showOverview ? (
          <QueryStatus query={overview} loading="Đang tải tổng quan…">
            <div className="ikiot-metric-grid">
              {metrics.map(({ icon: Icon, key, label, tone }) => {
                const value = overview.data?.[key];

                if (value === undefined) {
                  return null;
                }

                return (
                  <article className="ikiot-metric-card" key={key}>
                    <div className={`ikiot-metric-icon ${tone}`}>
                      <Icon aria-hidden="true" />
                    </div>
                    <span>{label}</span>
                    <strong>
                      {typeof value === 'number'
                        ? quantity.format(value)
                        : money.format(Number(value))}
                    </strong>
                  </article>
                );
              })}
            </div>
          </QueryStatus>
        ) : null}

        <div
          className={
            actions.length || showStatuses ? 'ikiot-dashboard-columns' : 'ikiot-dashboard-primary'
          }
        >
          <div className="ikiot-dashboard-primary">
            {showRevenue || showRecent ? (
              <section className="ikiot-panel ikiot-chart-panel">
                <div className="ikiot-panel-heading">
                  <div aria-label="Dữ liệu tổng quan" className="ikiot-chart-tabs" role="group">
                    {showRevenue ? (
                      <button
                        aria-pressed={!recentActive}
                        className={!recentActive ? 'is-active' : undefined}
                        onClick={() => setShowRecentOrders(false)}
                        type="button"
                      >
                        {range.from === range.to ? 'Doanh thu theo giờ' : 'Doanh thu theo ngày'}
                      </button>
                    ) : null}
                    {showRecent ? (
                      <button
                        aria-pressed={recentActive}
                        className={recentActive ? 'is-active' : undefined}
                        onClick={() => setShowRecentOrders(true)}
                        type="button"
                      >
                        Đơn hàng gần đây
                      </button>
                    ) : null}
                  </div>
                </div>
                {recentActive ? <RecentOrders range={range} /> : <DashboardRevenue range={range} />}
              </section>
            ) : null}

            <div className="ikiot-dashboard-bottom">
              {showStatuses ? (
                <StatusPanel
                  href={permissions.includes('orders.read') ? appRoutes.orders : undefined}
                  icon={ClipboardList}
                  items={
                    statuses.data?.map(({ status, count }) => ({
                      label: orderStatuses[status] ?? status,
                      count,
                    })) ?? []
                  }
                  query={statuses}
                  title="Tình trạng đơn hàng"
                />
              ) : null}
              {showAlerts ? (
                <StatusPanel
                  href={
                    permissions.includes('inventory.read') &&
                    permissions.includes('products.read') &&
                    permissions.includes('warehouses.read')
                      ? appRoutes.inventory
                      : undefined
                  }
                  icon={Box}
                  items={
                    alerts.data
                      ? [
                          { label: 'Sắp hết hàng', count: alerts.data.lowStock.length },
                          { label: 'Hết hàng', count: alerts.data.outOfStock.length },
                        ]
                      : []
                  }
                  query={alerts}
                  title="Cảnh báo tồn kho"
                  warning
                />
              ) : null}
              {showProducts ? (
                <ProductRanking
                  canRank={permissions.includes('dashboard.products')}
                  canSeeRevenue={permissions.includes('reports.products')}
                  range={range}
                />
              ) : null}
            </div>
          </div>

          {actions.length || showStatuses ? (
            <div className="ikiot-dashboard-side">
              {actions.length ? (
                <section className="ikiot-panel ikiot-quick-panel">
                  <h2>
                    <Zap aria-hidden="true" />
                    Thao tác nhanh
                  </h2>
                  <div className="ikiot-quick-actions">
                    {actions.map(({ icon: Icon, label, tone, href }) => (
                      <Link className="ikiot-quick-action" href={href} key={href}>
                        <span className={`ikiot-round-icon ${tone}`} aria-hidden="true">
                          <Icon />
                        </span>
                        <strong>{label}</strong>
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}
              {showStatuses ? (
                <StorePerformance
                  canSeeReports={permissions.includes('reports.sales')}
                  returnedOrders={overview.data?.returnedOrders}
                  statuses={statuses}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </ProtectedAuthShell>
  );
}

function ProductRanking({
  canRank,
  canSeeRevenue,
  range,
}: {
  canRank: boolean;
  canSeeRevenue: boolean;
  range: DateRange;
}) {
  const [tab, setTab] = useState<(typeof productTabs)[number]['id']>('fast');
  const activeTab = canRank ? (tab === 'revenue' && !canSeeRevenue ? 'fast' : tab) : 'revenue';
  const byRevenue = activeTab === 'revenue';
  const ranking = useDashboardQuery<RankingRow[]>(
    byRevenue ? 'reports/product-revenue' : 'dashboard/products',
    byRevenue ? range : { ...range, type: activeTab },
  );
  const rows = (ranking.data ?? [])
    .filter((row) => activeTab !== 'fast' || Number(row.quantity) > 0)
    .slice(0, 5);

  return (
    <section className="ikiot-panel ikiot-products-panel">
      <h2>
        <span className="ikiot-round-icon orange">
          <Flame aria-hidden="true" />
        </span>
        Sản phẩm
      </h2>
      <div aria-label="Xếp hạng sản phẩm" className="ikiot-product-tabs" role="group">
        {productTabs
          .filter(({ id }) => (id === 'revenue' ? canSeeRevenue : canRank))
          .map(({ id, title }) => (
            <button
              aria-pressed={activeTab === id}
              className={activeTab === id ? 'is-active' : undefined}
              key={id}
              onClick={() => setTab(id)}
              type="button"
            >
              {title}
            </button>
          ))}
      </div>
      <QueryStatus query={ranking} loading="Đang tải xếp hạng…">
        {rows.length ? (
          <ol className="ikiot-dashboard-ranking">
            {rows.map((row) => (
              <li key={row.productId ?? `${row.code}:${row.name}`}>
                <span title={row.code}>{row.name}</span>
                <strong>
                  {byRevenue
                    ? money.format(Number(row.revenue ?? 0))
                    : quantity.format(Number(row.quantity))}
                </strong>
              </li>
            ))}
          </ol>
        ) : (
          <p>Chưa có dữ liệu sản phẩm trong kỳ này.</p>
        )}
      </QueryStatus>
    </section>
  );
}

function StorePerformance({
  canSeeReports,
  returnedOrders,
  statuses,
}: {
  canSeeReports: boolean;
  returnedOrders?: number;
  statuses: ReturnType<typeof useDashboardQuery<OrderStatus[]>>;
}) {
  const all = statuses.data ?? [];
  const total = all.reduce((sum, row) => sum + row.count, 0);
  const summaries = [
    {
      label: 'Hoàn thành',
      count: all.find(({ status }) => status === 'COMPLETED')?.count ?? 0,
      tone: 'green',
    },
    {
      label: 'Đã hủy',
      count: all.find(({ status }) => status === 'CANCELLED')?.count ?? 0,
      tone: 'red',
    },
  ];

  return (
    <section className="ikiot-panel ikiot-performance-panel">
      <h2>
        <span className="ikiot-round-icon green">
          <Store aria-hidden="true" />
        </span>
        Hiệu suất cửa hàng
        {canSeeReports ? <Link href={appRoutes.reports}>Báo cáo ›</Link> : null}
      </h2>
      <QueryStatus query={statuses} loading="Đang tải hiệu suất…">
        <p>{total} đơn trong kỳ</p>
        <div className="ikiot-performance-grid">
          {summaries.map(({ label, count, tone }) => (
            <div className={`ikiot-performance-item ${tone}`} key={label}>
              <span>{label}</span>
              <strong>{total ? percent.format(count / total) : '—'}</strong>
              <small>{count} đơn</small>
            </div>
          ))}
          {returnedOrders !== undefined ? (
            <div className="ikiot-performance-item orange">
              <span>Hoàn hàng</span>
              <strong>{returnedOrders}</strong>
              <small>đơn có hoàn hàng trong kỳ</small>
            </div>
          ) : null}
        </div>
      </QueryStatus>
    </section>
  );
}

function StatusPanel({
  href,
  icon: Icon,
  items,
  query,
  title,
  warning = false,
}: {
  href?: string;
  icon: typeof ClipboardList;
  items: { label: string; count: number }[];
  query: React.ComponentProps<typeof QueryStatus>['query'];
  title: string;
  warning?: boolean;
}) {
  return (
    <section className="ikiot-panel ikiot-status-panel">
      <h2>
        <span className={`ikiot-round-icon ${warning ? 'red' : 'orange'}`}>
          <Icon aria-hidden="true" />
        </span>
        {title}
        {href ? (
          <Link href={href} aria-label={`Xem tất cả · ${title}`}>
            Xem tất cả ›
          </Link>
        ) : null}
      </h2>
      <QueryStatus query={query} loading="Đang tải…">
        {items.length ? (
          items.map(({ label, count }) => (
            <div className="ikiot-status-row" key={label}>
              <span className={`ikiot-round-icon ${warning ? 'red' : 'blue'}`}>
                <Clock3 aria-hidden="true" />
              </span>
              <span>{label}</span>
              <strong>{count}</strong>
            </div>
          ))
        ) : (
          <p>Chưa có đơn hàng trong kỳ này.</p>
        )}
      </QueryStatus>
    </section>
  );
}

function RecentOrders({ range }: { range: DateRange }) {
  const user = useAuthStore((state) => state.session?.user);
  const canReadOrder = user?.permissions.includes('orders.read');
  const orders = useDashboardQuery<RecentOrder[]>('dashboard/recent-orders', {
    ...range,
    limit: '5',
    sort: 'createdAt',
    direction: 'desc',
  });

  if (orders.isPending) {
    return <p role="status">Đang tải đơn hàng gần đây…</p>;
  }

  if (orders.isError) {
    return (
      <div>
        <p className="error-block" role="alert">
          {orders.error.message}
        </p>
        <button className="btn" type="button" onClick={() => void orders.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="ikiot-dashboard-recent-orders">
      {orders.data.length ? (
        <div className="ikiot-report-table-wrap">
          <table className="ikiot-report-table" aria-label="Đơn hàng gần đây">
            <thead>
              <tr>
                <th scope="col">Mã đơn</th>
                <th scope="col">Ngày tạo</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Tổng tiền</th>
              </tr>
            </thead>
            <tbody>
              {orders.data.map((order) => (
                <DetailTableRow
                  href={canReadOrder ? appRoutes.orderDetail(order.id) : undefined}
                  key={order.id}
                >
                  <td>
                    {canReadOrder ? (
                      <Link href={appRoutes.orderDetail(order.id)}>{order.code}</Link>
                    ) : (
                      order.code
                    )}
                  </td>
                  <td>
                    <time dateTime={order.createdAt}>
                      {orderDate.format(new Date(order.createdAt))}
                    </time>
                  </td>
                  <td>{orderStatuses[order.status] ?? order.status}</td>
                  <td>{money.format(Number(order.totalAmount))}</td>
                </DetailTableRow>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Chưa có đơn hàng trong kỳ này.</p>
      )}
      {canReadOrder ? <Link href={appRoutes.orders}>Xem tất cả đơn hàng ›</Link> : null}
    </div>
  );
}
