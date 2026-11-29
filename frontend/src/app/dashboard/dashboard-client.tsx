'use client';

import {
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  Bell,
  Box,
  CalendarDays,
  CheckCircle2,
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
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';
import { appRoutes } from '@/lib/routes';

interface DashboardData {
  metrics: { icon: string; label: string; tone: string; value: string }[];
  orderStatuses: { label: string; count: number }[];
  inventoryStatuses: { label: string; count: number }[];
  netRevenue: string;
  completedOrders: number;
}

const metricIcons = {
  average: ShoppingCart,
  orders: ClipboardList,
  profit: ArrowUpRight,
  revenue: CircleDollarSign,
} as const;

const quickActions = [
  { icon: Plus, label: 'Tạo đơn hàng', tone: 'orange', href: appRoutes.createOrder },
  { icon: Package, label: 'Sản phẩm', tone: 'purple', href: appRoutes.productsList },
  { icon: ArrowDownToLine, label: 'Nhập hàng', tone: 'green', href: appRoutes.importOrders },
  { icon: Tags, label: 'Khuyến mãi', tone: 'red', href: appRoutes.promotions },
  { icon: FileBarChart, label: 'Báo cáo', tone: 'blue', href: appRoutes.reports },
  { icon: Settings2, label: 'Cài đặt cửa hàng', tone: 'gray', href: appRoutes.storeConfiguration },
];

const orderStatuses: Record<string, string> = {
  DRAFT: 'Đơn nháp',
  CONFIRMED: 'Đã xác nhận',
  PACKING: 'Đang đóng gói',
  READY_TO_DELIVER: 'Chờ giao hàng',
  DELIVERING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

interface RecentOrder {
  id: string;
  code: string;
  createdAt: string;
  status: string;
  totalAmount: string;
}

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const orderDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export default function DashboardPage() {
  const user = useAuthStore((state) => state.session?.user);
  const [showRecentOrders, setShowRecentOrders] = useState(false);
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', user?.businessId],
    enabled: Boolean(user?.permissions?.includes('dashboard.overview')),
    queryFn: async (): Promise<DashboardData> => {
      const [overview, orders, alerts] = await Promise.all([
        apiClient.get<
          ApiSuccess<{
            completedOrders: number;
            netRevenue: string;
            averageOrderValue: string;
            grossProfit?: string;
          }>
        >('/dashboard/overview'),
        apiClient.get<ApiSuccess<{ status: string; count: number }[]>>('/dashboard/order-status'),
        apiClient.get<ApiSuccess<{ lowStock: unknown[]; outOfStock: unknown[] }>>(
          '/dashboard/inventory-alerts',
        ),
      ]);
      const money = (value: string) =>
        new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
          Number(value),
        );

      return {
        metrics: [
          {
            icon: 'revenue',
            label: 'Doanh thu thuần',
            tone: 'orange',
            value: money(overview.data.netRevenue),
          },
          {
            icon: 'orders',
            label: 'Đơn hoàn thành',
            tone: 'blue',
            value: String(overview.data.completedOrders),
          },
          {
            icon: 'average',
            label: 'Giá trị đơn trung bình',
            tone: 'purple',
            value: money(overview.data.averageOrderValue),
          },
          ...(overview.data.grossProfit === undefined
            ? []
            : [
                {
                  icon: 'profit',
                  label: 'Lợi nhuận gộp',
                  tone: 'green',
                  value: money(overview.data.grossProfit),
                },
              ]),
        ],
        orderStatuses: orders.data.map((item) => ({ label: item.status, count: item.count })),
        inventoryStatuses: [
          { label: 'Sắp hết hàng', count: alerts.data.lowStock.length },
          { label: 'Hết hàng', count: alerts.data.outOfStock.length },
        ],
        netRevenue: overview.data.netRevenue,
        completedOrders: overview.data.completedOrders,
      };
    },
  });
  const dashboard = dashboardQuery.data;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tổng quan">
      <div className="ikiot-dashboard-page">
        {dashboardQuery.isPending ? <p role="status">Đang tải tổng quan...</p> : null}
        {dashboardQuery.isError ? (
          <p className="error-block" role="alert">
            {dashboardQuery.error.message}
          </p>
        ) : null}
        <div className="ikiot-dashboard-heading">
          <div>
            <h1>Chào {user?.fullName ?? 'bạn'}!</h1>
            <p>{new Date().toLocaleDateString('vi-VN')} · Tình hình kinh doanh của cửa hàng bạn.</p>
          </div>
          <div className="ikiot-date-filter">
            <button className="is-active" type="button">
              Hôm nay
            </button>
            <button type="button">7 ngày</button>
            <button type="button">30 ngày</button>
            <button type="button">Tháng này</button>
            <button type="button">
              <CalendarDays />
              Tùy chỉnh
            </button>
          </div>
        </div>

        <div className="ikiot-metric-grid">
          {(dashboard?.metrics ?? []).map(({ icon, label, tone, value }) => {
            const Icon = metricIcons[icon as keyof typeof metricIcons] ?? CircleDollarSign;

            return (
              <article className="ikiot-metric-card" key={label}>
                <div className={`ikiot-metric-icon ${tone}`}>
                  <Icon />
                </div>
                <span>{label}</span>
                <strong>{value}</strong>
                <small>
                  <span>−</span> Chưa có số liệu hôm qua để so sánh
                </small>
              </article>
            );
          })}
        </div>

        <div className="ikiot-dashboard-columns">
          <div className="ikiot-dashboard-primary">
            <section className="ikiot-panel ikiot-chart-panel">
              <div className="ikiot-panel-heading">
                <div className="ikiot-chart-tabs">
                  <button
                    aria-pressed={!showRecentOrders}
                    className={!showRecentOrders ? 'is-active' : undefined}
                    onClick={() => setShowRecentOrders(false)}
                    type="button"
                  >
                    Doanh thu theo giờ
                  </button>
                  <button
                    aria-pressed={showRecentOrders}
                    className={showRecentOrders ? 'is-active' : undefined}
                    onClick={() => setShowRecentOrders(true)}
                    type="button"
                  >
                    Đơn hàng gần đây
                  </button>
                </div>
                <label className="ikiot-switch" hidden={showRecentOrders}>
                  <input defaultChecked type="checkbox" />
                  <span />
                  So với hôm qua
                </label>
              </div>
              {showRecentOrders ? <RecentOrders /> : null}
              <div hidden={showRecentOrders}>
                <div className="ikiot-chart-summary">
                  <span>
                    Doanh thu thuần{' '}
                    <strong>{Number(dashboard?.netRevenue ?? 0).toLocaleString('vi-VN')} ₫</strong>
                  </span>
                  <span>
                    Số đơn <strong>{dashboard?.completedOrders ?? 0}</strong>
                  </span>
                  <span>20/11/2026 · theo ngày hoàn thành, đã trừ trả hàng</span>
                </div>
                <div className="ikiot-line-chart">
                  <div className="ikiot-chart-y">
                    <span>4 ₫</span>
                    <span>3 ₫</span>
                    <span>2 ₫</span>
                    <span>1 ₫</span>
                    <span>0 ₫</span>
                  </div>
                  <div className="ikiot-chart-plot">
                    <div className="ikiot-grid-lines" />
                    <div className="ikiot-zero-line" />
                    <div className="ikiot-chart-x">
                      <span>1h</span>
                      <span>3h</span>
                      <span>5h</span>
                      <span>7h</span>
                      <span>9h</span>
                      <span>11h</span>
                      <span>13h</span>
                      <span>15h</span>
                      <span>17h</span>
                      <span>19h</span>
                      <span>21h</span>
                      <span>23h</span>
                    </div>
                  </div>
                </div>
                <div className="ikiot-chart-legend">
                  <span>
                    <i className="orange" />
                    Doanh thu thuần
                  </span>
                  <span>
                    <i className="blue" />
                    Số đơn (trục phải)
                  </span>
                  <span>
                    <i className="dash" />
                    Doanh thu hôm qua
                  </span>
                </div>
              </div>
            </section>

            <div className="ikiot-dashboard-bottom">
              <StatusPanel
                title="Tình trạng đơn hàng"
                icon={ClipboardList}
                items={dashboard?.orderStatuses ?? []}
              />
              <StatusPanel
                title="Cảnh báo tồn kho"
                icon={Box}
                items={dashboard?.inventoryStatuses ?? []}
                warning
              />
              <section className="ikiot-panel ikiot-products-panel">
                <h2>
                  <span className="ikiot-round-icon orange">
                    <Flame />
                  </span>
                  Sản phẩm
                </h2>
                <div className="ikiot-product-tabs">
                  <button className="is-active" type="button">
                    Bán chạy
                  </button>
                  <button type="button">Doanh thu</button>
                  <button type="button">Bán chậm</button>
                </div>
                <p>Chưa có sản phẩm nào bán được trong kỳ này.</p>
              </section>
            </div>
          </div>

          <div className="ikiot-dashboard-side">
            <section className="ikiot-panel ikiot-quick-panel">
              <h2>
                <Zap />
                Thao tác nhanh
              </h2>
              <div className="ikiot-quick-actions">
                {quickActions.map(({ icon: Icon, label, tone, href }) => (
                  <Link className="ikiot-quick-action" href={href} key={href}>
                    <span className={`ikiot-round-icon ${tone}`} aria-hidden="true">
                      <Icon />
                    </span>
                    <strong>{label}</strong>
                  </Link>
                ))}
              </div>
            </section>
            <section className="ikiot-panel ikiot-performance-panel">
              <h2>
                <span className="ikiot-round-icon green">
                  <Store />
                </span>
                Hiệu suất cửa hàng <a href="/reports">Báo cáo ›</a>
              </h2>
              <p>Trên 1 đơn tạo trong kỳ</p>
              <div className="ikiot-performance-grid">
                <Performance label="Hoàn thành" value="0%" icon={CheckCircle2} tone="green" />
                <Performance label="Đã hủy" value="0%" icon={XCircle} tone="red" />
                <Performance label="Hoàn hàng" value="0%" icon={ArrowDownToLine} tone="orange" />
              </div>
            </section>
            <section className="ikiot-panel ikiot-notice-panel">
              <h2>
                <span className="ikiot-round-icon blue">
                  <Bell />
                </span>
                Thông báo
              </h2>
              <strong>Gói dịch vụ sắp hết hạn</strong>
              <p>Gói Trial của bạn sẽ hết hạn sau 7 ngày. Gia hạn để không bị gián đoạn.</p>
              <small>khoảng 14 giờ trước</small>
            </section>
          </div>
        </div>
      </div>
    </ProtectedAuthShell>
  );
}

function RecentOrders() {
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocation();
  const allowed = Boolean(user?.permissions.includes('dashboard.recent-orders'));
  const canReadOrder = user?.permissions.includes('orders.read');
  const orders = useQuery({
    queryKey: [
      'dashboard',
      'recent-orders',
      user?.businessId,
      user?.id,
      location?.kind,
      location?.id,
    ],
    enabled: allowed,
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '5', sort: 'createdAt', direction: 'desc' });

      if (location) {
        params.set(location.kind === 'branches' ? 'branchId' : 'warehouseId', location.id);
      }

      const response = await apiClient.get<ApiSuccess<RecentOrder[]>>(
        `/dashboard/recent-orders?${params}`,
      );

      return response.data;
    },
  });

  if (!allowed) {
    return <p>Bạn chưa có quyền xem đơn hàng gần đây.</p>;
  }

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
                <tr key={order.id}>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Chưa có đơn hàng gần đây.</p>
      )}
      {canReadOrder ? <Link href={appRoutes.orders}>Xem tất cả đơn hàng ›</Link> : null}
    </div>
  );
}

function Performance({
  icon: Icon,
  label,
  tone,
  value,
}: {
  icon: typeof CheckCircle2;
  label: string;
  tone: string;
  value: string;
}) {
  return (
    <div className={`ikiot-performance-item ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>
        <Icon />0 đơn
      </small>
    </div>
  );
}

function StatusPanel({
  icon: Icon,
  items,
  title,
  warning = false,
}: {
  icon: typeof ClipboardList;
  items: { label: string; count: number }[];
  title: string;
  warning?: boolean;
}) {
  return (
    <section className="ikiot-panel ikiot-status-panel">
      <h2>
        <span className={`ikiot-round-icon ${warning ? 'red' : 'orange'}`}>
          <Icon />
        </span>
        {title}
        <a href="/reports">Xem tất cả ›</a>
      </h2>
      {items.map((item, index) => (
        <div className="ikiot-status-row" key={item.label}>
          <span className={`ikiot-round-icon ${warning ? 'red' : index === 1 ? 'purple' : 'blue'}`}>
            <Clock3 />
          </span>
          <span>{item.label}</span>
          <strong>{item.count}</strong>
        </div>
      ))}
    </section>
  );
}
