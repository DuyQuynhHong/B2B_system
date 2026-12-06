'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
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
import { ApiError } from '@/lib/api/api-error';
import { appRoutes } from '@/lib/routes';

import { ReportDateFilter } from './report-date-filter';
import {
  displayDate,
  displayRange,
  getReportPreset,
  previousRange,
  rangeDays,
  shiftDay,
  type DateRange,
} from './report-dates';
import { reportWorkbook } from './report-workbook';
import styles from './reports.module.css';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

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
    description: 'Số liệu bán hàng, thu chi và tồn kho theo kỳ.',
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
type ReportTableData = { headings: string[]; rows: ReportRow[]; totals?: string[] };

const orderLabels: Record<string, string> = {
  DRAFT: 'Nháp',
  CONFIRMED: 'Đã xác nhận',
  PACKING: 'Đang đóng gói',
  READY_TO_DELIVER: 'Chờ giao hàng',
  DELIVERING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

const stockThresholds = [5, 10, 20, 50].map((value) => ({
  value: String(value),
  label: `Ngưỡng tồn kho ≤ ${value}`,
}));

const reportPresentation: Partial<
  Record<ReportTab, { title: string; description: string; note?: string }>
> = {
  'Theo thời gian': {
    title: 'Doanh thu theo ngày',
    description: 'Số đơn hoàn tất, giá trị hàng trả và doanh thu thuần theo từng ngày trong kỳ.',
  },
  'Theo hàng hóa': {
    title: 'Doanh thu theo hàng hóa',
    description: 'Số lượng bán và doanh thu của từng mặt hàng trong kỳ sau khi ghi nhận hàng trả.',
    note: 'Hiển thị tối đa 50 mặt hàng có doanh thu cao nhất. Thành phần trong combo có dòng riêng, doanh thu được ghi ở dòng combo.',
  },
  'Theo khách hàng': {
    title: 'Doanh thu theo khách hàng',
    description: 'Số đơn hoàn tất và tổng giá trị đơn theo từng khách hàng trong kỳ.',
    note: 'Khách vãng lai được gom thành một dòng. Tỷ trọng được tính trên tổng giá trị đơn hoàn tất.',
  },
};

function number(value: number) {
  return value.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
}

function money(value: unknown): string {
  return value == null ? '—' : `${number(Number(value))} ₫`;
}

function share(value: number, total: number) {
  return total === 0
    ? '—'
    : `${((value / total) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(object) : [];
}

function lowStockContent(data: unknown, threshold: number): ReportTableData {
  const lowStock = objects(object(data).items)
    .filter((item) => Number(item.quantity) > 0 && Number(item.quantity) <= threshold)
    .sort((left, right) => Number(left.quantity) - Number(right.quantity));

  return {
    headings: ['STT', 'Hàng hóa', 'Mã hàng', 'Vị trí', 'Số lượng tồn'],
    rows: lowStock.map((item, index) => [
      String(index + 1),
      String(item.productName ?? '—'),
      String(item.productCode ?? '—'),
      String(item.warehouseName ?? '—'),
      number(Number(item.quantity)),
    ]),
  };
}

function ReportTable({
  data,
  empty = 'Không có số liệu trong kỳ',
  className = '',
  scroll = false,
}: {
  data: ReportTableData;
  empty?: string;
  className?: string;
  scroll?: boolean;
}) {
  return (
    <div className={`ikiot-report-table-wrap ${scroll ? styles.scrollTable : ''}`}>
      <table className={`ikiot-report-table ${className}`}>
        <thead>
          <tr>
            {data.headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, index) => (
            <tr
              className={data.totals?.includes(row[0]!) ? 'is-total' : undefined}
              key={`${row[0]}-${index}`}
            >
              {row.map((value, column) => (
                <td key={data.headings[column]}>{value}</td>
              ))}
            </tr>
          ))}
          {!data.rows.length ? (
            <tr>
              <td className={styles.emptyCell} colSpan={data.headings.length}>
                {empty}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function reportContent(
  tab: ReportTab,
  data: unknown,
  comparison: unknown,
  range: DateRange,
  prior: DateRange,
): ReportTableData {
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
    const rows = objects(data);
    const total = rows.reduce((sum, item) => sum + Number(item.revenue), 0);

    return {
      headings: ['STT', 'Hàng hóa', 'Số lượng bán', 'Doanh thu', 'Tỷ trọng'],
      rows: rows
        .slice(0, 50)
        .map((item, index) => [
          String(index + 1),
          String(item.name ?? ''),
          number(Number(item.quantity)),
          money(item.revenue),
          share(Number(item.revenue), total),
        ]),
    };
  }

  if (tab === 'Theo khách hàng') {
    const rows = objects(data).sort((a, b) => Number(b.amount) - Number(a.amount));
    const total = rows.reduce((sum, item) => sum + Number(item.amount), 0);

    return {
      headings: ['STT', 'Khách hàng', 'Số đơn', 'Giá trị đơn', 'Tỷ trọng'],
      rows: rows.map((item, index) => [
        String(index + 1),
        String(item.name ?? '—'),
        number(Number(item.count)),
        money(item.amount),
        share(Number(item.amount), total),
      ]),
    };
  }

  if (tab === 'Theo nhân viên') {
    return {
      headings: ['Nhân viên', 'Số đơn', 'Doanh thu'],
      rows: objects(data).map((item) => [
        String(item.name ?? item.key ?? '—'),
        String(item.count ?? 0),
        money(item.amount),
      ]),
    };
  }

  if (tab === 'Đơn hàng') {
    const groups = objects(data);
    const total = groups.reduce((count, item) => count + Number(item.count), 0);

    return {
      headings: ['Trạng thái', 'Số đơn', 'Tỷ lệ', 'Giá trị đơn'],
      rows: groups.map((item) => [
        orderLabels[String(item.status)] ?? String(item.status ?? '—'),
        number(Number(item.count)),
        total ? `${number((Number(item.count) / total) * 100)}%` : '—',
        money(item.amount),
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
    const quantities = new Map<string, number>();

    for (const item of objects(report.items)) {
      const key = String(item.productId);

      quantities.set(key, (quantities.get(key) ?? 0) + Number(item.quantity));
    }

    const balances = [...quantities.values()];

    return {
      headings: ['Chỉ tiêu', 'Giá trị'],
      rows: [
        ['Giá trị hàng tồn kho (theo giá vốn)', money(report.stockValue)],
        ['Tổng số lượng tồn', number(balances.reduce((total, quantity) => total + quantity, 0))],
        [
          'Số mặt hàng (SKU) đang có tồn',
          number(balances.filter((quantity) => quantity > 0).length),
        ],
        ['Số mặt hàng hết hàng', number(balances.filter((quantity) => quantity <= 0).length)],
      ],
    };
  }

  if (tab === 'Theo thời gian') {
    const daily = new Map(objects(report.dailyRevenue).map((row) => [String(row.date), row]));

    return {
      headings: ['Ngày', 'Số đơn', 'Hàng trả', 'Doanh thu thuần', 'Giá trị đơn TB'],
      rows: Array.from({ length: rangeDays(range) }, (_, index) => {
        const date = shiftDay(range.from, index);
        const row = daily.get(date);
        const count = Number(row?.orders ?? 0);
        const net = Number(row?.netRevenue ?? 0);

        return [
          displayDate(date),
          number(count),
          money(row?.refunds ?? 0),
          money(net),
          count ? money(net / count) : '—',
        ];
      }),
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
    ['Tỷ suất lợi nhuận gộp', 'profitMargin', 'percent'],
    ['Số đơn hoàn tất', 'completedOrders', 'count'],
    ['Số đơn có hàng trả', 'returnedOrders', 'count'],
    ['Số khách mua hàng', 'purchasingCustomers', 'count'],
    ['Giá trị đơn trung bình', 'averageOrderValue'],
  ] as const;

  function metric(values: Record<string, unknown>, key: string) {
    if (key !== 'profitMargin') {
      return values[key] == null ? null : Number(values[key]);
    }

    if (values.grossProfit == null || values.netRevenue == null) {
      return null;
    }

    return Number(values.netRevenue)
      ? (Number(values.grossProfit) / Number(values.netRevenue)) * 100
      : 0;
  }

  return {
    headings: [
      'Chỉ tiêu',
      `Kỳ này (${displayRange(range)})`,
      `Kỳ trước (${displayRange(prior)})`,
      'Chênh lệch',
      '% thay đổi',
    ],
    totals: ['Doanh thu thuần', 'Lợi nhuận gộp'],
    rows: metrics.map(([label, key, format]) => {
      const current = metric(report, key);
      const earlier = metric(previous, key);
      const difference =
        current == null || earlier == null ? null : Number((current - earlier).toFixed(4));
      const percent =
        difference == null || !earlier
          ? '—'
          : `${((difference / Math.abs(earlier)) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
      const formatValue = (value: number | null) => {
        if (value === null) {
          return '—';
        }

        if (format === 'percent') {
          return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
        }

        return format === 'count' ? number(value) : money(value);
      };

      return [label, formatValue(current), formatValue(earlier), formatValue(difference), percent];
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
  const [stockThreshold, setStockThreshold] = useState('10');
  const [lowStockPage, setLowStockPage] = useState(1);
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
  const [kind, locationId] = (location ? defaultLocation : (selectedLocation ?? '')).split(':');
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

    if (resource === 'cash-settlements') {
      return listResource(resource, {
        ...dates,
        branchId: locationFilters.branchId,
        page: currentPage,
        limit,
        sort: 'settlementDate',
      });
    }

    const filters = new URLSearchParams();

    if (resource !== 'inventory') {
      filters.set('from', dates.from);
      filters.set('to', dates.to);
    }

    for (const [key, value] of Object.entries(locationFilters)) {
      if (value) {
        filters.set(key, value);
      }
    }

    const endpoint =
      resource === 'orders'
        ? 'order-status'
        : resource === 'products'
          ? 'product-revenue'
          : resource;

    try {
      const data = await getResource<unknown>(`/reports/${endpoint}?${filters}`);

      if (item === 'Theo thời gian' && !Array.isArray(object(data).dailyRevenue)) {
        throw new Error('Máy chủ chưa có dữ liệu doanh thu theo ngày. Hãy cập nhật backend.');
      }

      return { data };
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.statusCode === 404 && (resource === 'orders' || resource === 'products')) {
          throw new Error('Máy chủ chưa có API cho báo cáo này. Hãy cập nhật backend.');
        }

        if (error.code === 'VALIDATION_ERROR' && error.details.length) {
          throw new Error(`Bộ lọc báo cáo không hợp lệ. ${error.details.join(' · ')}`);
        }
      }

      throw error;
    }
  }

  const paginated = path === 'cash-settlements';
  const report = useQuery({
    queryKey: [
      'reports',
      user?.businessId,
      user?.id,
      tab === 'Theo thời gian' ? 'sales-timeline' : path,
      locationFilters,
      path === 'inventory' ? null : from,
      path === 'inventory' ? null : to,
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
  const reportTotal = report.data?.meta?.total ?? content.rows.length;
  const reportPages =
    report.data?.meta?.totalPages ?? Math.max(1, Math.ceil(reportTotal / pageSize));
  const currentPage = Math.min(page, Math.max(1, reportPages));
  const reportRows = report.data?.meta
    ? content.rows
    : content.rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const stock =
    ready && path === 'inventory'
      ? lowStockContent(report.data?.data, Number(stockThreshold))
      : null;
  const stockPageSize = 10;
  const stockPages = Math.max(1, Math.ceil((stock?.rows.length ?? 0) / stockPageSize));
  const currentStockPage = Math.min(lowStockPage, stockPages);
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

    const sheets: { name: string; rows: ReportRow[] }[] = [
      { name: item, rows: [table.headings, ...table.rows] },
    ];

    if (item === 'Tồn kho') {
      const stock = lowStockContent(data, Number(stockThreshold));

      sheets.push({ name: 'Hàng sắp hết', rows: [stock.headings, ...stock.rows] });
    }

    return sheets;
  }

  const exportReport = useMutation({
    mutationFn: async (selection: string) => {
      const isCsv = selection === 'csv';
      const blob = isCsv
        ? await exportResource(path, {
            ...locationFilters,
            warehouseId: undefined,
            from,
            to,
          })
        : reportWorkbook(
            (
              await Promise.all((selection === 'all' ? exportable : [tab]).map(loadExportTable))
            ).flat(),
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
  const presentation = reportPresentation[tab];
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
            <h1>
              <WorkspacePageTitle title={screen.title} />
            </h1>
            <p>{screen.description}</p>
          </div>
        </div>
        <div className={styles.controls}>
          {dataFileActionsEnabled ? (
            <SearchFilter
              ariaLabel="Xuất Excel"
              disabled={!exportOptions.length || exportReport.isPending}
              onChange={(option) => exportReport.mutate(option)}
              options={exportOptions}
              triggerClassName="btn"
              triggerContent={
                <>
                  <FileSpreadsheet size={16} />{' '}
                  {exportReport.isPending ? 'Đang xuất…' : 'Xuất Excel'}
                </>
              }
              value=""
            />
          ) : null}
          <SearchFilter
            ariaLabel={`Phạm vi báo cáo: ${locationLabel}`}
            className={styles.locationFilter}
            disabled={Boolean(location) || locationOptions.length < 2}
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
          <h2>
            {availableTabs.length
              ? path === 'inventory'
                ? 'Tổng quan tồn kho'
                : path === 'orders'
                  ? 'Đơn hàng theo trạng thái'
                  : (presentation?.title ?? tab)
              : screen.label}
          </h2>
          {availableTabs.length ? (
            <p>
              {compare
                ? 'Doanh thu, giá vốn và lợi nhuận gộp so với kỳ liền trước có cùng số ngày.'
                : path === 'inventory'
                  ? 'Mức tồn tại thời điểm xem, độc lập với kỳ báo cáo.'
                  : path === 'orders'
                    ? 'Mọi đơn tạo trong kỳ, gồm cả đơn hủy và đơn có hàng trả.'
                    : (presentation?.description ?? `Khoảng thời gian ${displayRange(range)}`)}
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
          {dataFileActionsEnabled && exportReport.isError ? (
            <p className="error-block" role="alert">
              {exportReport.error.message}
            </p>
          ) : null}
          {ready ? (
            <ReportTable
              data={{ ...content, rows: reportRows }}
              className={
                path === 'inventory'
                  ? styles.compactTable
                  : tab === 'Theo hàng hóa' || tab === 'Theo khách hàng'
                    ? styles.rankedTable
                    : undefined
              }
              scroll={tab === 'Theo thời gian'}
            />
          ) : null}
          {ready && presentation?.note ? <small>{presentation.note}</small> : null}
          {ready && compare ? (
            <small>
              Doanh thu thuần đã trừ giá trị hàng trả. Lợi nhuận gộp tính theo giá vốn đã điều chỉnh
              phần hàng trả nhập lại kho. Dấu — biểu thị chỉ tiêu chưa có dữ liệu hoặc chưa được cấp
              quyền xem.
            </small>
          ) : null}
          {ready && path === 'orders' ? (
            <small>
              Giá trị đơn là tổng tiền của các đơn theo trạng thái hiện tại. Doanh thu ghi nhận được
              trình bày ở tab Kết quả bán hàng.
            </small>
          ) : null}
          {ready ? (
            <PaginationFooter
              ariaLabel="Phân trang báo cáo"
              isLoading={report.isFetching}
              page={currentPage}
              pageSize={pageSize}
              setPage={(next) => setOrderPage({ scope, page: next })}
              onPageSizeChange={setPageSize}
              total={reportTotal}
              totalPages={reportPages}
              totalLabel={report.data?.meta ? 'kỳ đối soát' : 'dòng báo cáo'}
              showRange
            />
          ) : null}
        </section>
        {stock ? (
          <section className={`ikiot-report-card ${styles.card}`}>
            <div className={styles.cardHeading}>
              <div>
                <h2>Hàng sắp hết</h2>
                <p>Mặt hàng còn tồn từ {stockThreshold} trở xuống theo từng vị trí.</p>
              </div>
              <SearchFilter
                ariaLabel="Ngưỡng tồn kho"
                onChange={(value) => {
                  setStockThreshold(value);
                  setLowStockPage(1);
                }}
                options={stockThresholds}
                triggerClassName="btn"
                value={stockThreshold}
              />
            </div>
            <ReportTable
              className={styles.stockTable}
              data={{
                ...stock,
                rows: stock.rows.slice(
                  (currentStockPage - 1) * stockPageSize,
                  currentStockPage * stockPageSize,
                ),
              }}
              empty="Không có mặt hàng sắp hết"
            />
            <PaginationFooter
              inline
              ariaLabel="Phân trang hàng sắp hết"
              page={currentStockPage}
              pageSize={stockPageSize}
              setPage={setLowStockPage}
              showRange
              total={stock.rows.length}
              totalLabel="dòng tồn kho"
              totalPages={stockPages}
            />
          </section>
        ) : null}
      </div>
    </ProtectedAuthShell>
  );
}
