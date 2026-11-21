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
import { useMockApiQuery } from '@/lib/mock-api/use-mock-api';

interface CashflowData {
  metrics: { icon: string; label: string; tone: string; value: string }[];
  filters: string[];
  emptyTitle: string;
  emptyDescription: string;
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
  const cashflowQuery = useMockApiQuery<CashflowData>(
    ['cashbook', 'summary'],
    apiEndpoints.mock.cashflow,
  );
  const cashflow = cashflowQuery.data;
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
            <button className="btn" type="button">
              <Wallet />
              Giao dịch SePay cần xử lý
            </button>
            <button className="btn" type="button">
              <RefreshCw />
              Làm mới
            </button>
          </div>
        </div>
        <div className="ikiot-cash-metrics">
          {(cashflow?.metrics ?? []).map(({ icon, label, tone, value }) => (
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
        <div className="ikiot-cash-filters">
          {(cashflow?.filters ?? []).map((label, index) => (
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
              <tbody />
            </table>
            <div className="ikiot-empty-state">
              <Wallet />
              <strong>{cashflow?.emptyTitle}</strong>
              <span>{cashflow?.emptyDescription}</span>
            </div>
          </div>
        </section>
        <div className="ikiot-pagination">
          <span>
            Hiển thị{' '}
            <button className="btn" type="button">
              20 <ChevronDown />
            </button>
          </span>
          <strong>Không có giao dịch</strong>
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
