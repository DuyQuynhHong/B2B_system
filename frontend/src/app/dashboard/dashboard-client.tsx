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

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useMockApiQuery } from '@/lib/mock-api/use-mock-api';
import { apiEndpoints } from '@/lib/api/endpoints';

interface DashboardData {
  metrics: { icon: string; label: string; tone: string; value: string }[];
  quickActions: { icon: string; label: string; tone: string }[];
  orderStatuses: string[];
  inventoryStatuses: string[];
}

const metricIcons = {
  average: ShoppingCart,
  orders: ClipboardList,
  profit: ArrowUpRight,
  revenue: CircleDollarSign,
} as const;

const quickActionIcons = {
  'create-order': Plus,
  imports: ArrowDownToLine,
  products: Package,
  promotions: Tags,
  reports: FileBarChart,
  settings: Settings2,
} as const;

const defaultQuickActions: DashboardData['quickActions'] = [
  { icon: 'create-order', label: 'Tạo đơn hàng', tone: 'orange' },
  { icon: 'products', label: 'Sản phẩm', tone: 'purple' },
  { icon: 'imports', label: 'Nhập hàng', tone: 'green' },
  { icon: 'promotions', label: 'Khuyến mãi', tone: 'red' },
  { icon: 'reports', label: 'Báo cáo', tone: 'blue' },
  { icon: 'settings', label: 'Cài đặt cửa hàng', tone: 'gray' },
];

export default function DashboardPage() {
  const dashboardQuery = useMockApiQuery<DashboardData>(
    ['ui', 'dashboard'],
    apiEndpoints.mock.dashboard,
  );
  const dashboard = dashboardQuery.data;
  const quickActions = dashboard?.quickActions.length
    ? dashboard.quickActions
    : defaultQuickActions;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tổng quan">
      <div className="ikiot-dashboard-page">
        <div className="ikiot-dashboard-heading">
          <div>
            <h1>Chào buổi chiều, h!</h1>
            <p>Thứ Sáu, 20/11/2026 · Đây là tình hình kinh doanh của cửa hàng bạn.</p>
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
                  <button className="is-active" type="button">
                    Doanh thu theo giờ
                  </button>
                  <button type="button">Đơn hàng gần đây</button>
                </div>
                <label className="ikiot-switch">
                  <input defaultChecked type="checkbox" />
                  <span />
                  So với hôm qua
                </label>
              </div>
              <div className="ikiot-chart-summary">
                <span>
                  Doanh thu thuần <strong>0 ₫</strong>
                </span>
                <span>
                  Số đơn <strong>0</strong>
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
                {quickActions.map(({ icon, label, tone }) => (
                  <QuickAction
                    icon={quickActionIcons[icon as keyof typeof quickActionIcons] ?? Plus}
                    key={label}
                    label={label}
                    tone={tone}
                  />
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

function QuickAction({
  icon: Icon,
  label,
  tone,
}: {
  icon: typeof Plus;
  label: string;
  tone: string;
}) {
  return (
    <button className="ikiot-quick-action" type="button">
      <span className={`ikiot-round-icon ${tone}`}>
        <Icon />
      </span>
      <strong>{label}</strong>
    </button>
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
  items: string[];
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
        <div className="ikiot-status-row" key={item}>
          <span className={`ikiot-round-icon ${warning ? 'red' : index === 1 ? 'purple' : 'blue'}`}>
            <Clock3 />
          </span>
          <span>{item}</span>
          <strong>0</strong>
        </div>
      ))}
    </section>
  );
}
