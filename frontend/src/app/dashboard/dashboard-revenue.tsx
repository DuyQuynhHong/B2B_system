'use client';

import { useState } from 'react';

import {
  displayDate,
  displayRange,
  previousRange,
  rangeDays,
  shiftDay,
  type DateRange,
} from '../reports/report-dates';
import { QueryStatus, useDashboardQuery } from '@/features/workspace/dashboard.queries';

interface RevenueRow {
  date: string;
  orders: number;
  netRevenue: string;
}

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const axisMoney = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const chartWidth = 600;
const chartHeight = 175;

export function DashboardRevenue({ range }: { range: DateRange }) {
  const [compare, setCompare] = useState(true);
  const granularity = range.from === range.to ? 'hour' : 'day';
  const previous = previousRange(range);
  const current = useDashboardQuery<RevenueRow[]>('dashboard/revenue', { ...range, granularity });
  const comparison = useDashboardQuery<RevenueRow[]>(
    'dashboard/revenue',
    { ...previous, granularity },
    compare,
  );
  const rows = current.data ?? [];
  const earlier = compare ? (comparison.data ?? []) : [];
  const total = rows.reduce((sum, row) => sum + Number(row.netRevenue), 0);
  const orders = rows.reduce((sum, row) => sum + row.orders, 0);
  const comparisonLabel = granularity === 'hour' ? 'So với ngày trước' : 'So với kỳ trước';

  return (
    <div className="ikiot-dashboard-revenue">
      <label className="ikiot-switch">
        <input
          checked={compare}
          onChange={(event) => setCompare(event.target.checked)}
          type="checkbox"
        />
        <span aria-hidden="true" />
        {comparisonLabel}
      </label>
      <QueryStatus query={current} loading="Đang tải doanh thu…">
        <div className="ikiot-chart-summary">
          <span>
            Doanh thu thuần <strong>{money.format(total)}</strong>
          </span>
          <span>
            Đơn hoàn thành <strong>{orders}</strong>
          </span>
          <span>{range.from === range.to ? displayDate(range.from) : displayRange(range)}</span>
        </div>
        {rows.length || earlier.length ? (
          <RevenuePlot
            hourly={granularity === 'hour'}
            range={range}
            previous={previous}
            rows={rows}
            earlier={comparison.data && compare ? earlier : undefined}
          />
        ) : (
          <p>Chưa có doanh thu trong kỳ này.</p>
        )}
        {compare ? (
          <QueryStatus query={comparison} loading="Đang tải dữ liệu so sánh…">
            <p className="ikiot-revenue-comparison">
              Kỳ trước ({displayRange(previous)}){' '}
              <strong>
                {money.format(earlier.reduce((sum, row) => sum + Number(row.netRevenue), 0))}
              </strong>
            </p>
          </QueryStatus>
        ) : null}
      </QueryStatus>
    </div>
  );
}

function RevenuePlot({
  hourly,
  range,
  previous,
  rows,
  earlier,
}: {
  hourly: boolean;
  range: DateRange;
  previous: DateRange;
  rows: RevenueRow[];
  earlier?: RevenueRow[];
}) {
  const dayCount = rangeDays(range);
  const step = hourly ? 1 : Math.max(1, Math.ceil(dayCount / 60));
  const length = hourly ? 24 : Math.ceil(dayCount / step);

  function buckets(data: RevenueRow[], from: string) {
    const values = Array<number>(length).fill(0);

    for (const row of data) {
      const offset = hourly
        ? Number(row.date.slice(11, 13))
        : rangeDays({ from, to: row.date }) - 1;
      const index = Math.floor(offset / step);

      if (index >= 0 && index < values.length) {
        values[index] += Number(row.netRevenue);
      }
    }

    return values;
  }

  const values = buckets(rows, range.from);
  const comparison = earlier ? buckets(earlier, previous.from) : [];
  const min = Math.min(0, ...values, ...comparison);
  const max = Math.max(0, ...values, ...comparison);
  const axisMax = max === min ? max + 1 : max;
  const x = (index: number) => (index * chartWidth) / Math.max(length - 1, 1);
  const y = (value: number) => ((axisMax - value) * chartHeight) / (axisMax - min);
  const points = (data: number[]) =>
    data.map((amount, index) => `${x(index)},${y(amount)}`).join(' ');
  const ticks = Array.from({ length: 5 }, (_, index) => axisMax - (index * (axisMax - min)) / 4);
  const labelInterval = Math.max(1, Math.ceil(length / 6));
  const label = (index: number) =>
    hourly ? `${index}h` : displayDate(shiftDay(range.from, index * step)).slice(0, 5);

  return (
    <figure className="ikiot-revenue-figure">
      <div className="ikiot-revenue-axis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick}>{axisMoney.format(tick)} ₫</span>
        ))}
      </div>
      <div className="ikiot-revenue-plot">
        <svg
          aria-label={
            hourly ? 'Biểu đồ doanh thu thuần theo giờ' : 'Biểu đồ doanh thu thuần theo ngày'
          }
          preserveAspectRatio="none"
          role="img"
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        >
          <title>Doanh thu thuần {displayRange(range)}</title>
          {ticks.map((tick) => (
            <line
              className="ikiot-revenue-grid"
              key={tick}
              x1="0"
              x2={chartWidth}
              y1={y(tick)}
              y2={y(tick)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {earlier ? (
            <polyline
              className="ikiot-revenue-prior"
              points={points(comparison)}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <polyline
            className="ikiot-revenue-current"
            points={points(values)}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div aria-hidden="true" className="ikiot-revenue-labels">
          {values.map((_, index) =>
            index % labelInterval === 0 ? (
              <span key={index} style={{ left: `${(x(index) * 100) / chartWidth}%` }}>
                {label(index)}
              </span>
            ) : null,
          )}
        </div>
      </div>
      <figcaption className="ikiot-chart-legend">
        <span>
          <i aria-hidden="true" />
          Doanh thu thuần
        </span>
        {earlier ? (
          <span>
            <i aria-hidden="true" className="dash" />
            Kỳ trước
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
