'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, MapPin, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listLocations } from '@/features/workspace/components/workspace-location-switcher';
import {
  exportResource,
  getResource,
  listResource,
  type RetailPage,
} from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { appRoutes } from '@/lib/routes';

import { ReportDateFilter } from './report-date-filter';
import {
  businessDate,
  displayDate,
  displayRange,
  getReportPreset,
  previousRange,
  type DateRange,
} from './report-dates';
import { reportWorkbook } from './report-workbook';
import styles from './reports.module.css';

const reports = {
  'Kết quả bán hàng': 'sales',
  'Theo thời gian': 'sales',
  'Theo hàng hóa': 'products',
  'Theo nhân viên': 'employees',
  'Theo khách hàng': 'customers',
  'Đơn hàng': 'orders',
  'Thu chi': 'cashflow',
  'Tồn kho': 'inventory',
  'Đối soát tiền': 'cash-settlements',
} as const;

type ReportTab = keyof typeof reports;
const tabs: readonly ReportTab[] = [
  'Kết quả bán hàng',
  'Theo thời gian',
  'Theo hàng hóa',
  'Theo khách hàng',
  'Đơn hàng',
  'Thu chi',
  'Tồn kho',
];

const screens = {
  summary: {
    label: 'Tổng hợp',
    title: 'Báo cáo tổng hợp',
    tabs,
    description: 'Số liệu bán hàng, thu chi và tồn kho theo kỳ. Có thể xuất các bảng sang Excel.',
  },
  employees: {
    label: 'Nhân viên',
    title: 'Báo cáo nhân viên',
    tabs: ['Theo nhân viên'],
    description: 'Số đơn và doanh thu theo từng nhân viên.',
  },
  revenue: {
    label: 'Sổ doanh thu',
    title: 'Sổ doanh thu',
    tabs: ['Theo thời gian'],
    description: 'Theo dõi giá trị đơn và số đơn hoàn tất theo ngày.',
  },
  reconciliation: {
    label: 'Đối soát tiền',
    title: 'Đối soát tiền',
    tabs: ['Đối soát tiền'],
    description: 'So sánh số tiền hệ thống và tiền thực tế theo từng kỳ đối soát của chi nhánh.',
  },
} satisfies Record<
  string,
  { label: string; title: string; tabs: readonly ReportTab[]; description: string }
>;

type ReportRow = string[];

function money(value: unknown): string {
  return value == null ? '—' : `${Number(value).toLocaleString('vi-VN')} ₫`;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(object) : [];
}

function reportContent(
  tab: ReportTab,
  data: unknown,
  comparison: unknown,
  range: DateRange,
  prior: DateRange,
): { headings: string[]; rows: ReportRow[]; totals?: string[] } {
  const report = object(data);

  if (tab === 'Đối soát tiền') {
    return {
      headings: ['Mã đối soát', 'Ngày', 'Tiền hệ thống', 'Tiền thực tế', 'Chênh lệch'],
      rows: objects(data).map((item) => [
        String(item.code ?? '—'),
        item.settlementDate ? displayDate(String(item.settlementDate).slice(0, 10)) : '—',
        money(item.systemCash),
        money(item.actualCash),
        money(item.difference),
      ]),
    };
  }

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
        displayDate(String(day.key ?? '')),
        String(day.count ?? 0),
        money(day.amount),
      ]),
    };
  }

  const previous = object(comparison);
  const metrics = [
    ['Doanh thu bán hàng', 'grossRevenue'],
    ['Hàng bán bị trả lại', 'creditedRevenue'],
    ['Thu nhập khác', 'otherIncome'],
    ['Doanh thu thuần', 'netRevenue'],
    ['Giá vốn hàng bán', 'salesCost'],
    ['Chi phí vận chuyển thực', 'actualShippingCost'],
    ['Phí sàn', 'platformFee'],
    ['Lợi nhuận gộp', 'grossProfit'],
  ] as const;

  return {
    headings: [
      'Chỉ tiêu',
      `Kỳ này (${displayRange(range)})`,
      `Kỳ trước (${displayRange(prior)})`,
      'Chênh lệch',
      '% thay đổi',
    ],
    totals: ['Doanh thu thuần', 'Lợi nhuận gộp'],
    rows: metrics.map(([label, key]) => {
      const current = report[key];
      const earlier = previous[key];
      const difference =
        current == null || earlier == null
          ? null
          : Number((Number(current) - Number(earlier)).toFixed(4));
      const percent =
        difference == null || !Number(earlier)
          ? '—'
          : `${((difference / Math.abs(Number(earlier))) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

      return [label, money(current), money(earlier), money(difference), percent];
    }),
  };
}

export function ReportScreen({ mode }: { mode: keyof typeof screens }) {
  const screen = screens[mode];
  const [selectedTab, setTab] = useState<ReportTab>(screen.tabs[0]!);
  const [range, setRange] = useState(() => getReportPreset('30 ngày qua'));
  const [selectedLocation, setSelectedLocation] = useState<string>();
  const [orderPage, setOrderPage] = useState({ scope: '', page: 1 });
  const [pageSize, setPageSize] = useState(20);
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocation();
  const { from, to } = range;
  const prior = previousRange(range);
  const availableTabs = screen.tabs.filter((item) => {
    const path = reports[item];
    const permission =
      path === 'orders' || path === 'cash-settlements' ? `${path}.read` : `reports.${path}`;

    return user?.permissions.includes(permission);
  });
  const tab = availableTabs.includes(selectedTab) ? selectedTab : (availableTabs[0] ?? selectedTab);
  const path = reports[tab];
  const branches = useQuery({
    queryKey: ['workspace-locations', user?.businessId, 'branches'],
    queryFn: () => listLocations('branches'),
    enabled: Boolean(user?.permissions.includes('branches.read')),
  });
  const warehouseEnabled = mode !== 'reconciliation';
  const warehouses = useQuery({
    queryKey: ['workspace-locations', user?.businessId, 'warehouses'],
    queryFn: () => listLocations('warehouses'),
    enabled: warehouseEnabled && Boolean(user?.permissions.includes('warehouses.read')),
  });
  const defaultLocation =
    location && (location.kind === 'branches' || warehouseEnabled)
      ? `${location.kind}:${location.id}`
      : '';
  const scopedBranch = user?.branchId;
  const [kind, locationId] = (selectedLocation ?? defaultLocation).split(':');
  const branchId = scopedBranch ?? (kind === 'branches' ? locationId : undefined);
  const warehouseId = warehouseEnabled && kind === 'warehouses' ? locationId : undefined;
  const locationValue = warehouseId
    ? `warehouses:${warehouseId}`
    : branchId
      ? `branches:${branchId}`
      : '';
  const locationOptions = [
    ...(!scopedBranch ? [{ value: '', label: 'Toàn cửa hàng' }] : []),
    ...(branches.data ?? [])
      .filter((item) => !scopedBranch || item.id === scopedBranch)
      .map((item) => ({
        value: `branches:${item.id}`,
        label: String(item.name),
        group: 'Chi nhánh',
      })),
    ...(warehouseEnabled
      ? (warehouses.data ?? []).map((item) => ({
          value: `warehouses:${item.id}`,
          label: String(item.name),
          group: 'Kho',
        }))
      : []),
  ];

  if (
    scopedBranch &&
    !locationOptions.some((option) => option.value === `branches:${scopedBranch}`)
  ) {
    locationOptions.unshift({
      value: `branches:${scopedBranch}`,
      label: 'Chi nhánh hiện tại',
      group: 'Chi nhánh',
    });
  }

  const locationFilters = { branchId, warehouseId };
  const scope = [user?.id, path, branchId, warehouseId, from, to, pageSize].join(':');
  const page = orderPage.scope === scope ? orderPage.page : 1;
  const compare = tab === 'Kết quả bán hàng';

  async function loadReport(
    item: ReportTab,
    dates: DateRange,
    currentPage = 1,
    limit = pageSize,
  ): Promise<{ data: unknown; meta?: RetailPage['meta'] }> {
    const resource = reports[item];

    if (resource === 'orders' || resource === 'cash-settlements') {
      return listResource(resource, {
        ...dates,
        branchId: locationFilters.branchId,
        warehouseId: resource === 'orders' ? locationFilters.warehouseId : undefined,
        page: currentPage,
        limit,
        sort: resource === 'orders' ? 'orderDate' : 'settlementDate',
      });
    }

    const filters = new URLSearchParams({ to: dates.to });

    if (resource !== 'inventory') {
      filters.set('from', dates.from);
    }

    for (const [key, value] of Object.entries(locationFilters)) {
      if (value) {
        filters.set(key, value);
      }
    }

    return { data: await getResource<unknown>(`/reports/${resource}?${filters}`) };
  }

  const paginated = path === 'orders' || path === 'cash-settlements';
  const report = useQuery({
    queryKey: [
      'reports',
      user?.businessId,
      user?.id,
      path,
      locationFilters,
      path === 'inventory' ? null : from,
      to,
      paginated ? { page, pageSize } : null,
    ],
    enabled: availableTabs.length > 0,
    queryFn: () => loadReport(tab, range, page),
  });
  const previous = useQuery({
    queryKey: [
      'reports',
      user?.businessId,
      user?.id,
      'sales',
      locationFilters,
      prior.from,
      prior.to,
      null,
    ],
    enabled: availableTabs.includes('Kết quả bán hàng') && compare,
    queryFn: () => loadReport('Kết quả bán hàng', prior),
  });
  const content = reportContent(tab, report.data?.data, previous.data?.data, range, prior);
  const ready = report.isSuccess && (!compare || previous.isSuccess);
  const exportable = availableTabs.filter((item) => {
    const resource = reports[item];

    return (
      (resource !== 'orders' && resource !== 'cash-settlements') ||
      user?.permissions.includes(`${resource}.export`)
    );
  });

  async function loadExportTable(item: ReportTab) {
    const result = await loadReport(item, range, 1, 100);
    const data = result.meta ? objects(result.data) : result.data;

    if (result.meta && Array.isArray(data)) {
      for (let index = 2; index <= result.meta.totalPages; index += 1) {
        const next = await loadReport(item, range, index, 100);

        data.push(...objects(next.data));
      }
    }

    const earlier = item === 'Kết quả bán hàng' ? await loadReport(item, prior) : undefined;
    const table = reportContent(item, data, earlier?.data, range, prior);

    return { name: item, rows: [table.headings, ...table.rows] };
  }

  const exportReport = useMutation({
    mutationFn: async (selection: string) => {
      const isCsv = selection === 'csv';
      const blob = isCsv
        ? await exportResource(path, {
            ...locationFilters,
            warehouseId: path === 'orders' ? warehouseId : undefined,
            from,
            to,
          })
        : reportWorkbook(
            await Promise.all((selection === 'all' ? exportable : [tab]).map(loadExportTable)),
          );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `bao-cao-${selection === 'all' ? 'tong-hop' : path}-${to}.${isCsv ? 'csv' : 'xml'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  const locationLabel =
    locationOptions.find((option) => option.value === locationValue)?.label ??
    (defaultLocation === locationValue ? location?.name : undefined) ??
    (warehouseId ? 'Kho đã chọn' : 'Chi nhánh đã chọn');
  const exportOptions = [
    ...(exportable.includes(tab) ? [{ value: 'current', label: 'Bảng đang xem (.xml)' }] : []),
    ...(exportable.length > 1 ? [{ value: 'all', label: 'Tất cả bảng có quyền xuất (.xml)' }] : []),
    ...(paginated && exportable.includes(tab)
      ? [{ value: 'csv', label: 'Xuất toàn bộ mục này (CSV)' }]
      : []),
  ];

  return (
    <ProtectedAuthShell description="" hidePageHeading title={screen.title}>
      <div className={`ikiot-inner-page ${styles.page}`}>
        <div className="ikiot-breadcrumb">
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <Link href={appRoutes.reports}>Báo cáo</Link>
          <span aria-hidden="true">›</span>
          {screen.label}
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>{screen.title}</h1>
            <p>{screen.description}</p>
          </div>
        </div>
        <div className={styles.controls}>
          <SearchFilter
            ariaLabel="Xuất Excel"
            disabled={!exportOptions.length || exportReport.isPending}
            onChange={(option) => exportReport.mutate(option)}
            options={exportOptions}
            triggerClassName="btn"
            triggerContent={
              <>
                <FileSpreadsheet size={16} /> {exportReport.isPending ? 'Đang xuất…' : 'Xuất Excel'}
              </>
            }
            value=""
          />
          <SearchFilter
            ariaLabel={`Phạm vi báo cáo: ${locationLabel}`}
            className={styles.locationFilter}
            disabled={locationOptions.length < 2}
            onChange={setSelectedLocation}
            options={locationOptions}
            triggerClassName={`btn ${styles.branchFilter}`}
            triggerContent={
              <>
                <MapPin size={16} />
                <span>{locationLabel}</span>
              </>
            }
            value={locationValue}
          />
          <ReportDateFilter onApply={setRange} value={range} />
          <button
            aria-label="Làm mới báo cáo"
            className="icon-button"
            disabled={
              !availableTabs.length || report.isFetching || (compare && previous.isFetching)
            }
            onClick={() => {
              void report.refetch();

              if (compare) {
                void previous.refetch();
              }
            }}
            type="button"
          >
            <RefreshCw />
          </button>
        </div>
        {mode === 'summary' && availableTabs.length ? (
          <div
            className={`ikiot-report-tabs ${styles.tabs}`}
            role="group"
            aria-label="Bảng báo cáo"
          >
            {availableTabs.map((item) => (
              <button
                aria-pressed={item === tab}
                className={item === tab ? 'is-active' : ''}
                key={item}
                onClick={() => setTab(item)}
                type="button"
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}
        <section className={`ikiot-report-card ${styles.card}`}>
          <h2>{availableTabs.length ? tab : screen.label}</h2>
          {availableTabs.length ? (
            <p>
              {compare
                ? 'Doanh thu, giá vốn và lợi nhuận gộp so với kỳ liền trước có cùng số ngày.'
                : path === 'inventory'
                  ? `Tồn kho đến hết ngày ${displayDate(to)}`
                  : `Khoảng thời gian ${displayRange(range)}`}
            </p>
          ) : (
            <p>Bạn chưa có quyền xem báo cáo.</p>
          )}
          {report.isLoading || (compare && previous.isLoading) ? (
            <p role="status">Đang tải báo cáo...</p>
          ) : null}
          {report.isError || (compare && previous.isError) ? (
            <p className="error-block" role="alert">
              {report.error?.message ?? previous.error?.message}
            </p>
          ) : null}
          {exportReport.isError ? (
            <p className="error-block" role="alert">
              {exportReport.error.message}
            </p>
          ) : null}
          {ready ? (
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
                    <tr
                      className={content.totals?.includes(row[0]!) ? 'is-total' : undefined}
                      key={`${row[0]}-${index}`}
                    >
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
              ariaLabel="Phân trang báo cáo"
              page={page}
              pageSize={pageSize}
              setPage={(next) => setOrderPage({ scope, page: next })}
              onPageSizeChange={setPageSize}
              total={report.data.meta.total}
              totalPages={report.data.meta.totalPages}
              totalLabel={path === 'orders' ? 'đơn hàng' : 'kỳ đối soát'}
              showRange
            />
          ) : null}
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
