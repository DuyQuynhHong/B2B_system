'use client';

import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { apiEndpoints } from '@/lib/api/endpoints';
import { useApiQuery } from '@/lib/api/use-api';

interface CashflowData {
  income: string;
  expense: string;
  net: string;
}

interface CashEntry {
  id: string;
  code: string;
  type: string;
  category: string;
  method: string;
  amount: string;
  note: string | null;
  occurredAt: string;
}

const filterOptions = [
  ['7 ngày qua', '30 ngày qua', '90 ngày qua', '12 tháng qua'],
  ['Tất cả loại', 'Tiền vào', 'Tiền ra'],
  ['Tất cả nguồn', 'Bán hàng', 'Nhà cung cấp'],
  ['Tất cả hạng mục', 'Kết', 'Quỹ chủ', 'Ngân hàng'],
  ['Tất cả quỹ', 'Két', 'Quỹ chủ', 'Ngân hàng'],
];

export default function CashflowPage() {
  const [openFilter, setOpenFilter] = useState<number | null>(null);
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const cashflowQuery = useApiQuery<CashflowData>(
    ['cashbook', 'summary'],
    apiEndpoints.cashbook.summary,
  );
  const entriesQuery = useApiQuery<CashEntry[]>(['cashbook', 'entries'], '/cashbook');
  const cashflow = cashflowQuery.data;
  const money = (value: string) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value));
  const metrics = cashflow
    ? [
        { icon: 'in', label: 'Tiền vào', tone: 'green', value: money(cashflow.income) },
        { icon: 'out', label: 'Tiền ra', tone: 'red', value: money(cashflow.expense) },
        { icon: 'balance', label: 'Chênh lệch', tone: 'blue', value: money(cashflow.net) },
      ]
    : [];
  const metricIcons = { balance: Wallet, in: ArrowDownRight, out: ArrowUpRight } as const;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Sổ thu chi">
      <div className="ikiot-inner-page">
        <div className="ikiot-breadcrumb">
          Trang chủ <span>›</span> Sổ thu chi
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Sổ thu chi</h1>
            <p>Danh sách chi tiết các khoản tiền vào và tiền ra</p>
          </div>
          <div className="ikiot-heading-actions">
            <button className="btn" disabled title="Chưa tích hợp SePay" type="button">
              <Wallet />
              Giao dịch SePay cần xử lý
            </button>
            <button
              className="btn"
              onClick={() => {
                void cashflowQuery.refetch();
                void entriesQuery.refetch();
              }}
              type="button"
            >
              <RefreshCw />
              Làm mới
            </button>
          </div>
        </div>
        <div className="ikiot-cash-metrics">
          {metrics.map(({ icon, label, tone, value }) => (
            <CashMetric
              icon={metricIcons[icon as keyof typeof metricIcons] ?? Wallet}
              key={label}
              label={label}
              metricIcon={icon}
              tone={tone}
              value={value}
            />
          ))}
        </div>
        {cashflowQuery.isError || entriesQuery.isError ? (
          <p className="error-block" role="alert">
            {cashflowQuery.error?.message ?? entriesQuery.error?.message}
          </p>
        ) : null}
        <div className="ikiot-cash-filters">
          {([] as string[]).map((label, index) => (
            <DropdownFilter
              key={label}
              onChange={(option) => {
                setSelectedFilters((current) => {
                  const next = [...current];

                  next[index] = option;

                  return next;
                });
                setOpenFilter(null);
              }}
              onToggle={() => setOpenFilter(openFilter === index ? null : index)}
              open={openFilter === index}
              options={filterOptions[index] ?? [label]}
              value={selectedFilters[index] ?? label}
            />
          ))}
        </div>
        <section className="ikiot-report-card ikiot-cash-table">
          <div className="ikiot-report-table-wrap">
            <table className="ikiot-report-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Loại</th>
                  <th>Hạng mục</th>
                  <th>Quỹ</th>
                  <th>Nội dung</th>
                  <th>Mã tham chiếu</th>
                  <th>Địa điểm</th>
                  <th>Phương thức</th>
                  <th>Số tiền</th>
                </tr>
              </thead>
              <tbody>
                {entriesQuery.data?.map((entry) => (
                  <tr key={entry.id}>
                    <td>{new Date(entry.occurredAt).toLocaleString('vi-VN')}</td>
                    <td>{entry.type === 'INCOME' ? 'Thu' : 'Chi'}</td>
                    <td>{entry.category}</td>
                    <td>—</td>
                    <td>{entry.note ?? '—'}</td>
                    <td>{entry.code}</td>
                    <td>—</td>
                    <td>{entry.method}</td>
                    <td>{money(entry.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {entriesQuery.data?.length === 0 ? (
              <div className="ikiot-empty-state">
                <Wallet />
                <strong>Chưa có giao dịch</strong>
                <span>Chưa có khoản thu chi được ghi sổ.</span>
              </div>
            ) : null}
          </div>
        </section>
        <div className="ikiot-pagination">
          <span>
            Hiển thị{' '}
            <button className="btn" type="button">
              20 <ChevronDown />
            </button>
          </span>
          <strong>{entriesQuery.data?.length ?? 0} giao dịch</strong>
          <span>
            Trang 1 / 1{' '}
            <button className="btn" disabled type="button">
              Trước
            </button>
            <button className="btn" disabled type="button">
              Tiếp
            </button>
          </span>
        </div>
      </div>
    </ProtectedAuthShell>
  );
}

function CashMetric({
  icon: Icon,
  label,
  metricIcon,
  tone,
  value,
}: {
  icon: typeof ArrowDownRight;
  label: string;
  metricIcon: string;
  tone: string;
  value: string;
}) {
  return (
    <article className="ikiot-cash-metric">
      <span>{label}</span>
      <Icon className={`${tone} cash-metric-icon cash-metric-icon-${metricIcon}`} />
      <strong className={tone}>{value}</strong>
    </article>
  );
}
