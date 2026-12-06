'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  FileSpreadsheet,
  Inbox,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { getResource } from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import type { ManagedLocation } from '@/lib/api/types';
import { appRoutes } from '@/lib/routes';
import { ReportLocationFilter } from './location-report-filter';
import { ReportDateFilter } from './report-date-filter';
import { getReportPreset } from './report-dates';
import { downloadReport } from './report-workbook';
import styles from './reports.module.css';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

type Ledger = {
  rows: ({ id: string } & Record<string, string | null>)[];
  total: number;
  totalPages: number;
  totals: Record<string, string>;
};

const revenueHeadings = [
  'Ngày',
  'Loại',
  'Đơn hàng',
  'Chi nhánh',
  'Nguồn',
  'Tiền hàng',
  'Vận chuyển',
  'Thu nhập khác',
  'Tổng',
  'Giá vốn',
];
const cashHeadings = [
  'Thời gian',
  'Loại',
  'Hạng mục',
  'Quỹ',
  'Nội dung',
  'Mã tham chiếu',
  'Địa điểm',
  'Phương thức',
  'Số tiền',
];
const categories: Record<string, string> = {
  order_collection: 'Thu tiền đơn hàng',
  order_refund: 'Hoàn tiền đơn hàng',
  supplier_payment: 'Trả nhà cung cấp',
};
const funds: Record<string, string> = {
  cash: 'Két chi nhánh',
  owner: 'Quỹ chủ',
  bank: 'Ngân hàng',
  other: 'Khác',
};
const sources: Record<string, string> = {
  sales: 'Bán hàng',
  supplier: 'Nhà cung cấp',
  manual: 'Phiếu thu chi',
};
const methods: Record<string, string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  CARD: 'Thẻ',
  E_WALLET: 'Ví điện tử',
  OTHER: 'Khác',
};
const channels: Record<string, string> = {
  POS: 'Bán tại quầy',
  MANUAL: 'Đơn tạo tay',
  ONLINE: 'Trực tuyến',
};
const clock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
});
const calendar = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function ledgerMoney(value?: string | null) {
  return value == null
    ? '—'
    : Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 4 }) + ' ₫';
}

function ledgerCells(row: Ledger['rows'][number], cash: boolean) {
  const value = (key: string) => row[key] ?? '—';
  const date = new Date(value('date'));

  return cash
    ? [
        clock.format(date),
        row.type === 'INCOME' ? 'Thu' : 'Chi',
        categories[value('category')] ?? value('category'),
        funds[value('fund')] ?? value('fund'),
        value('note'),
        value('reference'),
        value('location'),
        methods[value('method')] ?? value('method'),
        ledgerMoney(row.amount),
      ]
    : [
        calendar.format(date),
        row.type === 'SALE' ? 'Bán hàng' : 'Hàng trả',
        value('orderCode'),
        value('branch'),
        channels[value('channel')] ?? value('channel'),
        ledgerMoney(row.merchandise),
        ledgerMoney(row.shipping),
        '—',
        ledgerMoney(row.total),
        ledgerMoney(row.salesCost),
      ];
}

function options(all: string, labels: Record<string, string>) {
  return [
    { value: '', label: all },
    ...Object.entries(labels).map(([value, label]) => ({ value, label })),
  ];
}

export function LedgerScreen({ cash = false }: { cash?: boolean }) {
  const user = useAuthStore((state) => state.session?.user);
  const workspace = useWorkspaceLocation();
  const [selection, setSelection] = useState<ManagedLocation>();
  const location = workspace ?? selection;
  const [range, setRange] = useState(() => getReportPreset('30 ngày qua'));
  const [only, setOnly] = useState({ type: '', source: '', category: '', fund: '' });
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const branchId = location?.kind === 'branches' ? location.id : undefined;
  const warehouseId = location?.kind === 'warehouses' ? location.id : undefined;
  const endpoint = cash ? 'cash-ledger' : 'revenue-ledger';
  const permission = cash ? 'cashbook.read' : 'reports.sales';
  const allowed = Boolean(user?.permissions.includes(permission));
  const canReadOrders = user?.permissions.includes('orders.read');
  const exportAllowed = allowed && (!cash || user?.permissions.includes('cashbook.export'));
  const title = cash ? 'Sổ thu chi' : 'Sổ doanh thu';
  const headings = cash ? cashHeadings : revenueHeadings;
  const filters = { from: range.from, to: range.to, branchId, warehouseId, ...only };

  function load(current: number, limit: number) {
    const query = new URLSearchParams({ page: String(current), limit: String(limit) });

    for (const [key, value] of Object.entries(filters)) {
      if (value) {
        query.set(key, value);
      }
    }

    return getResource<Ledger>(`/reports/${endpoint}?${query}`);
  }

  const report = useQuery({
    queryKey: [endpoint, user?.businessId, user?.id, filters, page, pageSize],
    queryFn: () => load(page, pageSize),
    enabled: allowed,
  });
  const exportMutation = useMutation({
    mutationFn: async () => {
      const first = await load(1, 100);
      const rows = [...first.rows];

      for (let index = 2; index <= first.totalPages; index += 1) {
        rows.push(...(await load(index, 100)).rows);
      }

      downloadReport(`${endpoint}-${range.to}`, [
        { name: title, rows: [headings, ...rows.map((row) => ledgerCells(row, cash))] },
      ]);
    },
  });
  const changeFilter = (key: keyof typeof only) => (value: string) => {
    setOnly((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  };
  const totals = report.data?.totals;
  const metrics = cash
    ? [
        { key: 'income', label: 'Tiền vào', Icon: ArrowDownRight },
        { key: 'expense', label: 'Tiền ra', Icon: ArrowUpRight },
        { key: 'net', label: 'Số dư ròng', Icon: Wallet },
      ]
    : [
        { key: 'net', label: 'Doanh thu thuần' },
        { key: 'merchandise', label: 'Tiền hàng' },
        { key: 'shipping', label: 'Phí vận chuyển thu khách' },
        { key: 'otherIncome', label: 'Thu nhập khác' },
        { key: 'salesCost', label: 'Giá vốn' },
        { key: 'shippingCost', label: 'Phí vận chuyển thực' },
        { key: 'platformFee', label: 'Phí sàn' },
      ];
  const EmptyIcon = cash ? Wallet : Inbox;

  return (
    <ProtectedAuthShell description="" hidePageHeading title={title}>
      <div className={`ikiot-inner-page ${styles.page} ${styles.ledger}`}>
        <div className="ikiot-breadcrumb">
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <Link href={appRoutes.reports}>Báo cáo</Link>
          <span aria-hidden="true">›</span>
          {title}
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>
              <WorkspacePageTitle title={title} />
            </h1>
            <p>
              {cash
                ? 'Theo dõi tiền thực vào và ra theo ngày phát sinh, địa điểm và quỹ.'
                : 'Ghi doanh thu theo ngày đơn hoàn thành và ghi giảm theo ngày hoàn tiền.'}
            </p>
          </div>
          {allowed ? (
            <div className="ikiot-heading-actions">
              {cash && user?.permissions.includes('cash-settlements.read') ? (
                <Link className="btn" href={`${appRoutes.cashReconciliation}#chuyen-khoan`}>
                  Chuyển khoản chờ xác nhận
                </Link>
              ) : null}
              {dataFileActionsEnabled && exportAllowed ? (
                <button
                  className="btn"
                  type="button"
                  disabled={exportMutation.isPending || !report.isSuccess}
                  onClick={() => exportMutation.mutate()}
                >
                  <FileSpreadsheet size={16} /> Xuất Excel
                </button>
              ) : null}
              <button
                className="btn"
                type="button"
                onClick={() => void report.refetch()}
                disabled={report.isFetching}
              >
                <RefreshCw size={16} /> Làm mới
              </button>
            </div>
          ) : null}
        </div>
        {!allowed ? (
          <p>Bạn chưa có quyền xem {title.toLocaleLowerCase('vi-VN')}.</p>
        ) : (
          <>
            <div className={`${styles.metrics} ${cash ? styles.cashMetrics : ''}`}>
              {metrics.map(({ key, label, ...metric }) => {
                const Icon = 'Icon' in metric ? metric.Icon : null;

                return (
                  <article className={styles.metric} key={key}>
                    <span>
                      {label}
                      {Icon ? <Icon size={16} /> : null}
                    </span>
                    <strong
                      className={
                        cash
                          ? key === 'expense' || Number(totals?.[key]) < 0
                            ? styles.negative
                            : styles.positive
                          : undefined
                      }
                    >
                      {ledgerMoney(totals?.[key])}
                    </strong>
                  </article>
                );
              })}
            </div>
            {!cash ? (
              <small>
                Tổng cộng trên toàn bộ bộ lọc. Dấu — biểu thị chỉ tiêu chưa có dữ liệu ghi nhận.
              </small>
            ) : null}
            <div className={styles.ledgerFilters}>
              <ReportLocationFilter
                disabled={Boolean(workspace)}
                location={location}
                onChange={(value) => {
                  setSelection(value);
                  setPage(1);
                }}
              />
              <ReportDateFilter
                value={range}
                onApply={(value) => {
                  setRange(value);
                  setPage(1);
                }}
              />
              <SearchFilter
                ariaLabel="Loại bút toán"
                value={only.type}
                onChange={changeFilter('type')}
                options={options(
                  'Tất cả loại',
                  cash
                    ? { INCOME: 'Tiền vào', EXPENSE: 'Tiền ra' }
                    : { SALE: 'Bán hàng', RETURN: 'Hàng trả' },
                )}
              />
              {cash ? (
                <>
                  <SearchFilter
                    ariaLabel="Nguồn giao dịch"
                    value={only.source}
                    onChange={changeFilter('source')}
                    options={options('Tất cả nguồn', sources)}
                  />
                  <SearchFilter
                    ariaLabel="Hạng mục"
                    value={only.category}
                    onChange={changeFilter('category')}
                    options={options('Tất cả hạng mục', categories)}
                  />
                  <SearchFilter
                    ariaLabel="Quỹ"
                    value={only.fund}
                    onChange={changeFilter('fund')}
                    options={options('Tất cả quỹ', funds)}
                  />
                </>
              ) : null}
            </div>
            {report.error || exportMutation.error ? (
              <p className="error-block" role="alert">
                {report.error?.message ?? exportMutation.error?.message}
              </p>
            ) : null}
            <div className={`ikiot-report-table-wrap ${styles.ledgerTable}`}>
              <table className="ikiot-report-table">
                <thead>
                  <tr>
                    {headings.map((heading) => (
                      <th key={heading} scope="col">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.data?.rows.map((row) => (
                    <DetailTableRow
                      href={
                        canReadOrders && row.orderId
                          ? appRoutes.orderDetail(row.orderId)
                          : undefined
                      }
                      key={row.id}
                    >
                      {ledgerCells(row, cash).map((value, index) => (
                        <td key={headings[index]}>{value}</td>
                      ))}
                    </DetailTableRow>
                  ))}
                </tbody>
              </table>
              {report.isLoading ? (
                <p className={styles.ledgerStatus} role="status">
                  Đang tải dữ liệu…
                </p>
              ) : null}
              {report.isSuccess && report.data.rows.length === 0 ? (
                <div className="ikiot-empty-state">
                  <EmptyIcon />
                  <strong>{cash ? 'Chưa có giao dịch nào' : 'Không có dữ liệu'}</strong>
                  <span>Chưa có dòng nào phù hợp với bộ lọc hiện tại</span>
                </div>
              ) : null}
            </div>
            <PaginationFooter
              page={page}
              setPage={setPage}
              pageSize={pageSize}
              onPageSizeChange={(value) => {
                setPageSize(value);
                setPage(1);
              }}
              total={report.data?.total ?? 0}
              totalPages={report.data?.totalPages ?? 1}
              isLoading={report.isFetching}
              totalLabel={cash ? 'giao dịch' : 'bút toán'}
            />
          </>
        )}
      </div>
    </ProtectedAuthShell>
  );
}
