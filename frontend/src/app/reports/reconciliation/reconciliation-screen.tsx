'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { useQuery } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, FileSpreadsheet, RefreshCw, Scale } from 'lucide-react';
import Link from 'next/link';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { useState } from 'react';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { getResource } from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import type { ManagedLocation } from '@/lib/api/types';
import { appRoutes } from '@/lib/routes';
import { ledgerMoney } from '../ledger-screen';
import { ReportLocationFilter } from '../location-report-filter';
import { downloadReport } from '../report-workbook';
import styles from '../reports.module.css';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

type Amount = { count: number; amount: string };
type ExceptionList = Amount & {
  rows: { id: string; orderId: string; orderCode: string; amount: string }[];
};
type Reconciliation = {
  asOf: string;
  pendingBank: ExceptionList;
  overpaid: ExceptionList;
  owner: { income: string; expense: string; net: string };
  warehouse: Amount;
  refunds: Amount;
};

const views = [
  { key: 'shipper', label: 'Shipper chưa nộp' },
  { key: 'bank', label: 'Chuyển khoản chờ xác nhận' },
  { key: 'overpaid', label: 'Thu dư cần hoàn' },
  { key: 'held', label: 'Tiền giữ treo' },
  { key: 'reference', label: 'Số dư tham khảo' },
] as const;
const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
});

export function ReconciliationScreen() {
  const user = useAuthStore((state) => state.session?.user);
  const workspace = useWorkspaceLocation();
  const [selection, setSelection] = useState<ManagedLocation>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const location = workspace ?? selection;
  const [view, setView] = useState<(typeof views)[number]['key']>(() =>
    typeof window !== 'undefined' && window.location.hash === '#chuyen-khoan'
      ? 'bank'
      : 'reference',
  );
  const branchId = location?.kind === 'branches' ? location.id : '';
  const warehouseId = location?.kind === 'warehouses' ? location.id : '';
  const locationParams = new URLSearchParams();

  if (branchId) {
    locationParams.set('branchId', branchId);
  }

  if (warehouseId) {
    locationParams.set('warehouseId', warehouseId);
  }

  const allowed = Boolean(user?.permissions.includes('cash-settlements.read'));
  const report = useQuery({
    queryKey: ['money-reconciliation', user?.businessId, user?.id, branchId, warehouseId],
    queryFn: () =>
      getResource<Reconciliation>(
        '/reports/money-reconciliation' + (locationParams.size ? `?${locationParams}` : ''),
      ),
    enabled: allowed,
  });
  const data = report.data;
  const records = { bank: data?.pendingBank, overpaid: data?.overpaid };
  const selected = view === 'bank' || view === 'overpaid' ? records[view] : null;
  const totalRows = selected?.rows.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = selected?.rows.slice((currentPage - 1) * pageSize, currentPage * pageSize) ?? [];
  const canReadOrders = user?.permissions.includes('orders.read');
  const reference = data
    ? [
        {
          title: 'Quỹ chủ',
          value: ledgerMoney(data.owner.net),
          description: 'Phiếu thu và chi tiền mặt được ghi ngoài chi nhánh.',
        },
        {
          title: 'Tiền mặt tại quầy kho',
          value: ledgerMoney(data.warehouse.amount),
          description: `${data.warehouse.count} khoản thu tiền mặt của đơn nhận tại kho tổng.`,
        },
        {
          title: 'Hoàn tiền mặt cho đơn nhận tại kho',
          value: `${data.refunds.count} lần · ${ledgerMoney(data.refunds.amount)}`,
          description:
            'Các khoản hoàn tiền mặt cho đơn đã thanh toán tiền mặt và nhận tại kho tổng.',
        },
      ]
    : [];

  function exportReport() {
    if (!data) {
      return;
    }

    downloadReport('doi-soat-tien', [
      {
        name: 'Số dư tham khảo',
        rows: [
          ['Chỉ tiêu', 'Giá trị'],
          ...reference.map(({ title, value }) => [title, value]),
          ['Quỹ chủ · Tiền vào', ledgerMoney(data.owner.income)],
          ['Quỹ chủ · Tiền ra', ledgerMoney(data.owner.expense)],
        ],
      },
      {
        name: 'Chuyển khoản chờ xác nhận',
        rows: [
          ['Đơn hàng', 'Số tiền'],
          ...data.pendingBank.rows.map((row) => [row.orderCode, ledgerMoney(row.amount)]),
        ],
      },
      {
        name: 'Thu dư cần hoàn',
        rows: [
          ['Đơn hàng', 'Số tiền'],
          ...data.overpaid.rows.map((row) => [row.orderCode, ledgerMoney(row.amount)]),
        ],
      },
    ]);
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đối soát tiền">
      <div className={`ikiot-inner-page ${styles.page} ${styles.ledger}`}>
        <div className="ikiot-breadcrumb">
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <Link href={appRoutes.reports}>Báo cáo</Link>
          <span aria-hidden="true">›</span>Đối soát tiền
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>
              <WorkspacePageTitle title="Đối soát tiền" />
            </h1>
            <p>
              {data
                ? `Tình trạng lúc ${time.format(new Date(data.asOf))} · ${location?.name ?? 'Toàn cửa hàng'}`
                : 'Theo dõi các khoản cần xác nhận và số dư tham khảo.'}
            </p>
          </div>
          {allowed ? (
            <div className="ikiot-heading-actions">
              <ReportLocationFilter
                disabled={Boolean(workspace)}
                location={location}
                onChange={setSelection}
              />
              {dataFileActionsEnabled && user?.permissions.includes('cash-settlements.export') ? (
                <button className="btn" type="button" disabled={!data} onClick={exportReport}>
                  <FileSpreadsheet size={16} /> Xuất Excel
                </button>
              ) : null}
              <button
                className="btn"
                type="button"
                disabled={report.isFetching}
                onClick={() => void report.refetch()}
              >
                <RefreshCw size={16} /> Làm mới
              </button>
            </div>
          ) : null}
        </div>
        {!allowed ? <p>Bạn chưa có quyền xem đối soát tiền.</p> : null}
        {report.isLoading ? <p role="status">Đang tải đối soát…</p> : null}
        {report.error ? (
          <p className="error-block" role="alert">
            {report.error.message}
          </p>
        ) : null}
        {data ? (
          <>
            <p
              className={
                data.pendingBank.count || data.overpaid.count ? undefined : styles.positive
              }
            >
              {data.pendingBank.count || data.overpaid.count
                ? 'Có khoản cần kiểm tra.'
                : 'Không có chuyển khoản chờ xác nhận hoặc đơn thu dư.'}
            </p>
            <div
              className={`${styles.metrics} ${styles.reconciliationMetrics}`}
              aria-label="Các mục đối soát"
            >
              {views.map(({ key, label }) => {
                const record = key === 'bank' || key === 'overpaid' ? records[key] : null;
                const Icon =
                  key === 'reference' ? Scale : record?.count === 0 ? CircleCheck : CircleAlert;
                const status =
                  key === 'reference'
                    ? 'Ngoài két'
                    : record
                      ? record.count
                        ? ledgerMoney(record.amount)
                        : 'Đã khớp'
                      : 'Chưa theo dõi';

                return (
                  <button
                    className={styles.metric}
                    key={key}
                    type="button"
                    aria-pressed={view === key}
                    onClick={() => {
                      setView(key);
                      setPage(1);
                    }}
                  >
                    <span>
                      <Icon size={17} />
                      {label}
                    </span>
                    <strong className={record?.count === 0 ? styles.positive : undefined}>
                      {status}
                    </strong>
                    <small>
                      {key === 'reference'
                        ? 'Quỹ chủ, quầy kho và hoàn tiền'
                        : record
                          ? record.count
                            ? `${record.count} khoản`
                            : 'Không có khoản nào'
                          : 'Chưa có dữ liệu đối soát'}
                    </small>
                  </button>
                );
              })}
            </div>
            {view === 'reference' ? (
              <>
                <p>Số dư tham khảo cho các khoản phát sinh ngoài két chi nhánh.</p>
                <div className={styles.referenceGrid}>
                  {reference.map(({ title, value, description }, index) => (
                    <section className="ikiot-report-card" key={title}>
                      <div className={styles.referenceHeading}>
                        <h2>{title}</h2>
                        <strong>{value}</strong>
                      </div>
                      <p>{description}</p>
                      {index === 0 ? (
                        <div className={styles.ownerTotals}>
                          <div>
                            Tiền vào{' '}
                            <strong className={styles.positive}>
                              {ledgerMoney(data.owner.income)}
                            </strong>
                          </div>
                          <div>
                            Tiền ra{' '}
                            <strong className={styles.negative}>
                              {ledgerMoney(data.owner.expense)}
                            </strong>
                          </div>
                        </div>
                      ) : null}
                    </section>
                  ))}
                </div>
              </>
            ) : (
              <section
                className="ikiot-report-card"
                id={view === 'bank' ? 'chuyen-khoan' : undefined}
              >
                <h2>{views.find((item) => item.key === view)?.label}</h2>
                {selected?.rows.length ? (
                  <div className="ikiot-report-table-wrap">
                    <table className="ikiot-report-table">
                      <thead>
                        <tr>
                          <th scope="col">Đơn hàng</th>
                          <th scope="col">Số tiền</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <DetailTableRow
                            href={
                              canReadOrders && row.orderId
                                ? appRoutes.orderDetail(row.orderId)
                                : undefined
                            }
                            key={row.id}
                          >
                            <td>{row.orderCode}</td>
                            <td>{ledgerMoney(row.amount)}</td>
                          </DetailTableRow>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>
                    {selected
                      ? 'Không có khoản nào cần xử lý.'
                      : 'Hệ thống chưa ghi nhận dữ liệu cho mục này.'}
                  </p>
                )}
              </section>
            )}
            {selected ? (
              <PaginationFooter
                isLoading={report.isFetching}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                page={currentPage}
                pageSize={pageSize}
                setPage={setPage}
                showRange
                total={totalRows}
                totalLabel="giao dịch"
                totalPages={totalPages}
              />
            ) : null}
          </>
        ) : null}
      </div>
    </ProtectedAuthShell>
  );
}
