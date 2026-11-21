'use client';

import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  FileSpreadsheet,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { getResource, listResource } from '@/features/workspace/retail.api';

const tabs = [
  'Kết quả bán hàng',
  'Theo thời gian',
  'Theo hàng hóa',
  'Theo nhân viên',
  'Theo khách hàng',
  'Đơn hàng',
  'Thu chi',
  'Tồn kho',
  'Phân tích',
];

const periods = [
  '7 ngày qua',
  '30 ngày qua',
  '90 ngày qua',
  'Tháng này',
  'Tháng trước',
  'Năm nay',
  '12 tháng qua',
];

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function reportRange(period: string): { from: string; to: string } {
  const today = new Date();
  let start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let end = today;

  if (period === 'Tháng này') {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (period === 'Tháng trước') {
    start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    end = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (period === 'Năm nay') {
    start = new Date(today.getFullYear(), 0, 1);
  } else if (period === '12 tháng qua') {
    start = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
  } else {
    const days = period === '7 ngày qua' ? 7 : period === '90 ngày qua' ? 90 : 30;

    start.setDate(today.getDate() - days + 1);
  }

  return { from: dateKey(start), to: dateKey(end) };
}

type ReportRow = string[];

function money(value: unknown): string {
  return `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(object) : [];
}

function reportContent(tab: string, data: unknown): { headings: string[]; rows: ReportRow[] } {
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
        String(item.key ?? ''),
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
        String(item.orderDate ?? '').slice(0, 10),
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
    const groups = new Map<string, { count: number; amount: number }>();

    for (const order of objects(report.orders)) {
      const day = String(order.orderDate ?? '').slice(0, 10);
      const current = groups.get(day) ?? { count: 0, amount: 0 };

      groups.set(day, {
        count: current.count + 1,
        amount: current.amount + Number(order.totalAmount ?? 0),
      });
    }

    return {
      headings: ['Ngày', 'Số đơn hoàn tất', 'Giá trị đơn'],
      rows: [...groups]
        .sort(([left], [right]) => right.localeCompare(left))
        .map(([day, value]) => [day, String(value.count), money(value.amount)]),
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
  const [tab, setTab] = useState(tabs[0]);
  const [period, setPeriod] = useState(periods[1]);
  const [periodOpen, setPeriodOpen] = useState(false);
  const { from, to } = reportRange(period);
  const path =
    tab === 'Theo hàng hóa'
      ? 'products'
      : tab === 'Theo nhân viên'
        ? 'employees'
        : tab === 'Theo khách hàng'
          ? 'customers'
          : tab === 'Thu chi'
            ? 'cashflow'
            : tab === 'Tồn kho'
              ? 'inventory'
              : tab === 'Phân tích'
                ? 'profit'
                : 'sales';
  const report = useQuery({
    queryKey: ['reports', path, tab, from, to],
    queryFn: async () => {
      if (tab === 'Đơn hàng') {
        return (await listResource('orders', { from, to, limit: 100 })).data;
      }

      return getResource<unknown>(`/reports/${path}?from=${from}&to=${to}`);
    },
  });
  const content = reportContent(tab, report.data);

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
            <button className="btn" onClick={() => setTab(tabs[0])} type="button">
              <BarChart3 />
              Sổ doanh thu
            </button>
            <button className="btn" onClick={() => setTab('Thu chi')} type="button">
              <Scale />
              Đối soát tiền
            </button>
          </div>
        </div>
        <div className="ikiot-report-controls">
          <span>
            <CalendarDays />
            Kỳ báo cáo:{' '}
            <strong>
              {from} – {to}
            </strong>
          </span>
          <div>
            <button
              className="btn"
              disabled
              title="Xuất Excel chưa được hỗ trợ cho tất cả báo cáo"
              type="button"
            >
              <FileSpreadsheet />
              Xuất Excel <ChevronDown />
            </button>
            <DropdownFilter
              onChange={(label) => {
                setPeriod(label);
                setPeriodOpen(false);
              }}
              onToggle={() => setPeriodOpen((open) => !open)}
              open={periodOpen}
              options={periods}
              triggerClassName="btn"
              value={period}
            />
            <button
              aria-label="Làm mới báo cáo"
              className="icon-button"
              onClick={() => void report.refetch()}
              type="button"
            >
              <RefreshCw />
            </button>
          </div>
        </div>
        <div className="ikiot-report-tabs">
          {tabs.map((item) => (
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
          <h2>{tab}</h2>
          <p>
            Khoảng thời gian {from} đến {to}
          </p>
          {report.isPending ? <p role="status">Đang tải báo cáo...</p> : null}
          {report.isError ? (
            <p className="error-block" role="alert">
              {report.error.message}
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
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
