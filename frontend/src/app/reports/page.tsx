'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { BarChart3, CalendarDays, FileSpreadsheet, RefreshCw, Scale } from 'lucide-react';
import { useState } from 'react';

import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  exportResource,
  getResource,
  listResource,
  type RetailPage,
} from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';

const reports = {
  'Kết quả bán hàng': 'sales',
  'Theo thời gian': 'sales',
  'Theo hàng hóa': 'products',
  'Theo nhân viên': 'employees',
  'Theo khách hàng': 'customers',
  'Đơn hàng': 'orders',
  'Thu chi': 'cashflow',
  'Tồn kho': 'inventory',
  'Phân tích': 'profit',
} as const;

type ReportTab = keyof typeof reports;
const tabs = Object.keys(reports) as ReportTab[];

const periods = [
  '7 ngày qua',
  '30 ngày qua',
  '90 ngày qua',
  'Tháng này',
  'Tháng trước',
  'Năm nay',
  '12 tháng qua',
];

const businessDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

function reportRange(period: string): { from: string; to: string } {
  const today = new Date(`${businessDate.format(new Date())}T00:00:00Z`);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const day = today.getUTCDate();
  let start = new Date(today);
  let end = today;

  if (period === 'Tháng này') {
    start = new Date(Date.UTC(year, month, 1));
  } else if (period === 'Tháng trước') {
    start = new Date(Date.UTC(year, month - 1, 1));
    end = new Date(Date.UTC(year, month, 0));
  } else if (period === 'Năm nay') {
    start = new Date(Date.UTC(year, 0, 1));
  } else if (period === '12 tháng qua') {
    const lastDay = new Date(Date.UTC(year - 1, month + 1, 0)).getUTCDate();

    start = new Date(Date.UTC(year - 1, month, Math.min(day, lastDay)));
  } else {
    const days = period === '7 ngày qua' ? 7 : period === '90 ngày qua' ? 90 : 30;

    start.setUTCDate(day - days + 1);
  }

  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

type ReportRow = string[];

function reportCsv(rows: ReportRow[]) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const safe =
            /^[\s\uFEFF]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;

          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(','),
    )
    .join('\r\n');

  return new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
}

function money(value: unknown): string {
  return value == null ? '—' : `${Number(value).toLocaleString('vi-VN')} ₫`;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(object) : [];
}

function reportContent(tab: ReportTab, data: unknown): { headings: string[]; rows: ReportRow[] } {
  const report = object(data);

  if (tab === 'Theo hàng hóa') {
    return {
      headings: ['Mã', 'Hàng hóa', 'Số lượng bán', 'Giá vốn'],
      rows: objects(data).map((item) => [
        String(item.code ?? ''),
        String(item.name ?? ''),
        String(item.quantity ?? 0),
        money(item.salesCost),
      ]),
    };
  }

  if (tab === 'Theo nhân viên' || tab === 'Theo khách hàng') {
    return {
      headings: [tab === 'Theo nhân viên' ? 'Nhân viên' : 'Khách hàng', 'Số đơn', 'Doanh thu'],
      rows: objects(data).map((item) => [
        String(item.name ?? item.key ?? '—'),
        String(item.count ?? 0),
        money(item.amount),
      ]),
    };
  }

  if (tab === 'Đơn hàng') {
    return {
      headings: ['Mã đơn', 'Ngày đặt', 'Trạng thái', 'Giá trị'],
      rows: objects(data).map((item) => [
        String(item.code ?? ''),
        item.orderDate ? businessDate.format(new Date(String(item.orderDate))) : '—',
        String(item.status ?? ''),
        money(item.totalAmount),
      ]),
    };
  }

  if (tab === 'Thu chi') {
    return {
      headings: ['Chỉ tiêu', 'Số tiền'],
      rows: [
        ['Tiền vào', money(report.inflow)],
        ['Tiền ra', money(report.outflow)],
        ['Chênh lệch', money(report.net)],
      ],
    };
  }

  if (tab === 'Tồn kho') {
    return {
      headings: ['Chỉ tiêu', 'Giá trị'],
      rows: [
        ['Giá trị tồn kho', money(report.stockValue)],
        ['Thời điểm', String(report.asOf ?? '')],
      ],
    };
  }

  if (tab === 'Theo thời gian') {
    return {
      headings: ['Ngày', 'Số đơn hoàn tất', 'Giá trị đơn'],
      rows: objects(report.daily).map((day) => [
        String(day.key ?? ''),
        String(day.count ?? 0),
        money(day.amount),
      ]),
    };
  }

  return {
    headings: ['Chỉ tiêu', 'Giá trị'],
    rows: [
      ['Số đơn hoàn tất', String(report.completedOrders ?? 0)],
      ['Doanh thu bán hàng', money(report.grossRevenue)],
      ['Doanh thu thuần', money(report.netRevenue)],
      ['Giá vốn', money(report.salesCost)],
      ['Lợi nhuận gộp', money(report.grossProfit)],
      ['Giá trị đơn trung bình', money(report.averageOrderValue)],
    ],
  };
}

export default function ReportsPage() {
  const [selectedTab, setTab] = useState<ReportTab>('Kết quả bán hàng');
  const [period, setPeriod] = useState(periods[1]);
  const [orderPage, setOrderPage] = useState({ scope: '', page: 1 });
  const [pageSize, setPageSize] = useState(20);
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocation();
  const { from, to } = reportRange(period);
  const availableTabs = tabs.filter((item) => {
    const path = reports[item];
    const permission = path === 'orders' ? 'orders.read' : `reports.${path}`;

    return (
      user?.permissions.includes(permission) &&
      (path !== 'profit' || user.permissions.includes('data.profit.read'))
    );
  });
  const tab = availableTabs.includes(selectedTab) ? selectedTab : (availableTabs[0] ?? selectedTab);
  const path = reports[tab];
  const locationFilters = {
    branchId: location?.kind === 'branches' ? location.id : undefined,
    warehouseId: location?.kind === 'warehouses' ? location.id : undefined,
  };
  const scope = [user?.id, location?.kind, location?.id, from, to, pageSize].join(':');
  const page = orderPage.scope === scope ? orderPage.page : 1;
  const report = useQuery<{ data: unknown; meta?: RetailPage['meta'] }>({
    queryKey: [
      'reports',
      user?.businessId,
      user?.id,
      path,
      locationFilters,
      path === 'inventory' ? null : from,
      to,
      path === 'orders' ? { page, pageSize } : null,
    ],
    enabled: availableTabs.length > 0,
    queryFn: async () => {
      if (path === 'orders') {
        return listResource('orders', {
          ...locationFilters,
          from,
          to,
          page,
          limit: pageSize,
          sort: 'orderDate',
        });
      }

      const filters = new URLSearchParams({ to });

      if (path !== 'inventory') {
        filters.set('from', from);
      }

      for (const [name, value] of Object.entries(locationFilters)) {
        if (value) {
          filters.set(name, value);
        }
      }

      return { data: await getResource<unknown>(`/reports/${path}?${filters}`) };
    },
  });
  const content = reportContent(tab, report.data?.data);
  const canExport =
    report.isSuccess && (path !== 'orders' || user?.permissions.includes('orders.export'));
  const exportReport = useMutation({
    mutationFn: async () => {
      const blob =
        path === 'orders'
          ? await exportResource('orders', { ...locationFilters, from, to, sort: 'orderDate' })
          : reportCsv([content.headings, ...content.rows]);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `bao-cao-${path === 'sales' && tab === 'Theo thời gian' ? 'theo-ngay' : path}-${to}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Báo cáo">
      <div className="ikiot-inner-page">
        <div className="ikiot-breadcrumb">
          Trang chủ <span>›</span> Báo cáo
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Báo cáo</h1>
            <p>Số liệu bán hàng, thu chi và tồn kho theo kỳ</p>
          </div>
          <div className="ikiot-heading-actions">
            <button
              className="btn"
              disabled={!availableTabs.includes('Kết quả bán hàng')}
              onClick={() => setTab('Kết quả bán hàng')}
              type="button"
            >
              <BarChart3 />
              Sổ doanh thu
            </button>
            <button
              className="btn"
              disabled={!availableTabs.includes('Thu chi')}
              onClick={() => setTab('Thu chi')}
              type="button"
            >
              <Scale />
              Đối soát tiền
            </button>
          </div>
        </div>
        <div className="ikiot-report-controls">
          <span>
            <CalendarDays />
            Kỳ báo cáo: <strong>{path === 'inventory' ? to : `${from} – ${to}`}</strong>
          </span>
          <div>
            <button
              className="btn"
              disabled={!canExport || exportReport.isPending}
              onClick={() => exportReport.mutate()}
              type="button"
            >
              <FileSpreadsheet />
              {exportReport.isPending ? 'Đang xuất…' : 'Xuất CSV'}
            </button>
            <SearchFilter
              ariaLabel="Kỳ báo cáo"
              onChange={setPeriod}
              options={periods}
              triggerClassName="btn"
              value={period}
            />
            <button
              aria-label="Làm mới báo cáo"
              className="icon-button"
              disabled={!availableTabs.length || report.isFetching}
              onClick={() => void report.refetch()}
              type="button"
            >
              <RefreshCw />
            </button>
          </div>
        </div>
        <div className="ikiot-report-tabs">
          {availableTabs.map((item) => (
            <button
              className={item === tab ? 'is-active' : ''}
              key={item}
              onClick={() => setTab(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
        <section className="ikiot-report-card">
          <h2>{availableTabs.length ? tab : 'Báo cáo'}</h2>
          {availableTabs.length ? (
            <p>
              {path === 'inventory'
                ? `Tồn kho đến hết ngày ${to}`
                : `Khoảng thời gian ${from} đến ${to}`}
              {location ? ` · ${location.name}` : ''}
            </p>
          ) : (
            <p>Bạn chưa có quyền xem báo cáo.</p>
          )}
          {report.isLoading ? <p role="status">Đang tải báo cáo...</p> : null}
          {report.isError ? (
            <p className="error-block" role="alert">
              {report.error.message}
            </p>
          ) : null}
          {exportReport.isError ? (
            <p className="error-block" role="alert">
              {exportReport.error.message}
            </p>
          ) : null}
          {report.isSuccess ? (
            <div className="ikiot-report-table-wrap">
              <table className="ikiot-report-table">
                <thead>
                  <tr>
                    {content.headings.map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {content.rows.map((row, index) => (
                    <tr key={`${row[0]}-${index}`}>
                      {row.map((value, column) => (
                        <td key={content.headings[column]}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {content.rows.length === 0 ? (
                <div className="ikiot-report-empty">Không có số liệu trong kỳ</div>
              ) : null}
            </div>
          ) : null}
          {report.isSuccess && report.data.meta ? (
            <PaginationFooter
              ariaLabel="Phân trang báo cáo đơn hàng"
              page={page}
              pageSize={pageSize}
              setPage={(next) => setOrderPage({ scope, page: next })}
              onPageSizeChange={setPageSize}
              total={report.data.meta.total}
              totalPages={report.data.meta.totalPages}
              totalLabel="đơn hàng"
              showRange
            />
          ) : null}
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
