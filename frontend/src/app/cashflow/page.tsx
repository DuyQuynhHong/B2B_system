'use client';

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { Modal } from '@/components/ui/modal';
import { createResource, listResource } from '@/features/workspace/retail.api';
import { apiEndpoints } from '@/lib/api/endpoints';
import { useApiQuery } from '@/lib/api/use-api';

interface CashflowData {
  income: string;
  expense: string;
  net: string;
}

export default function CashflowPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [dateRange, setDateRange] = useState('30');
  const [source, setSource] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [fund, setFund] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    type: 'INCOME',
    branchId: '',
    category: '',
    amount: '',
    method: 'CASH',
    note: '',
  });
  const branches = useQuery({
    queryKey: ['cashbook', 'branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const cashflowQuery = useApiQuery<CashflowData>(
    ['cashbook', 'summary'],
    apiEndpoints.cashbook.summary,
  );
  const entriesQuery = useQuery({
    queryKey: ['cashbook', 'entries', page, dateRange, type, source],
    queryFn: () =>
      listResource('cashbook', {
        page,
        limit: 20,
        type,
      }),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource(form.type === 'INCOME' ? 'cashbook/income' : 'cashbook/expense', {
        branchId: form.branchId,
        category: form.category.trim(),
        amount: form.amount,
        method: form.method,
        note: form.note.trim() || undefined,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ type: 'INCOME', branchId: '', category: '', amount: '', method: 'CASH', note: '' });
      await client.invalidateQueries({ queryKey: ['cashbook'] });
    },
  });
  const cashflow = cashflowQuery.data;
  const money = (value: string) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value));
  const metrics = cashflow
    ? [
        { icon: 'in', label: 'Tiền vào', tone: 'green', value: money(cashflow.income) },
        { icon: 'out', label: 'Tiền ra', tone: 'red', value: money(cashflow.expense) },
        { icon: 'balance', label: 'Số dư ròng', tone: 'green', value: money(cashflow.net) },
      ]
    : [];
  const metricIcons = { balance: Wallet, in: ArrowDownRight, out: ArrowUpRight } as const;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Sổ thu chi">
      <div className="ikiot-inner-page cashflow-page">
        <div className="ikiot-breadcrumb">
          Trang chủ <span>›</span> Sổ thu chi
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Sổ thu chi</h1>
            <p>Danh sách chi tiết các khoản tiền vào và tiền ra</p>
          </div>
          <div className="ikiot-heading-actions">
            <button className="btn" title="Chưa tích hợp SePay" type="button">
              <AlertTriangle />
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
          <select
            aria-label="Khoảng thời gian"
            className="ikiot-filter"
            onChange={(event) => {
              setDateRange(event.target.value);
              setPage(1);
            }}
            value={dateRange}
          >
            <option value="7">7 ngày qua</option>
            <option value="30">30 ngày qua</option>
            <option value="90">90 ngày qua</option>
            <option value="12m">12 tháng qua</option>
          </select>
          <select
            aria-label="Loại giao dịch"
            className="ikiot-filter"
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
            value={type}
          >
            <option value="">Tất cả loại</option>
            <option value="INCOME">Tiền vào</option>
            <option value="EXPENSE">Tiền ra</option>
          </select>
          <select
            aria-label="Nguồn giao dịch"
            className="ikiot-filter"
            onChange={(event) => {
              setSource(event.target.value);
              setPage(1);
            }}
            value={source}
          >
            <option value="">Tất cả nguồn</option>
            <option value="sales">Bán hàng</option>
            <option value="supplier">Nhà cung cấp</option>
          </select>
          <select
            aria-label="Hạng mục"
            className="ikiot-filter"
            onChange={(event) => setCategory(event.target.value)}
            value={category}
          >
            <option value="">Tất cả hạng mục</option>
            <option value="order_collection">Thu tiền đơn hàng</option>
            <option value="order_refund">Hoàn tiền đơn hàng</option>
            <option value="customer_change">Tiền thối cho khách</option>
            <option value="supplier_payment">Trả nhà cung cấp</option>
            <option value="unassigned_order">Tiền về chưa gắn đơn</option>
            <option value="unassigned_refund">Hoàn tiền chưa gắn đơn</option>
          </select>
          <select
            aria-label="Quỹ"
            className="ikiot-filter"
            onChange={(event) => setFund(event.target.value)}
            value={fund}
          >
            <option value="">Tất cả quỹ</option>
            <option value="cash">Két</option>
            <option value="owner">Quỹ chủ</option>
            <option value="bank">Ngân hàng</option>
          </select>
        </div>
        <section aria-label="Danh sách giao dịch" className="ikiot-cash-table">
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
                {entriesQuery.data?.data.map((entry) => (
                  <tr key={entry.id}>
                    <td>{new Date(String(entry.occurredAt)).toLocaleString('vi-VN')}</td>
                    <td>{entry.type === 'INCOME' ? 'Thu' : 'Chi'}</td>
                    <td>{String(entry.category ?? '')}</td>
                    <td>—</td>
                    <td>{String(entry.note ?? '—')}</td>
                    <td>{String(entry.code ?? '')}</td>
                    <td>—</td>
                    <td>{String(entry.method ?? '')}</td>
                    <td>{money(String(entry.amount ?? 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {entriesQuery.data?.data.length === 0 ? (
              <div className="ikiot-empty-state">
                <Wallet />
                <strong>Chưa có giao dịch nào</strong>
                <span>Không có giao dịch nào trong khoảng thời gian này</span>
              </div>
            ) : null}
          </div>
        </section>
        <div className="ikiot-pagination ikiot-cash-pagination">
          <span>
            Hiển thị{' '}
            <button className="btn" disabled type="button">
              20 <ChevronDown />
            </button>
          </span>
          <strong>{entriesQuery.data?.meta.total ?? 0} giao dịch</strong>
          <span>
            Trang {page} / {entriesQuery.data?.meta.totalPages ?? 1}{' '}
            <button
              className="btn"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              type="button"
            >
              Trước
            </button>
            <button
              className="btn"
              disabled={page >= (entriesQuery.data?.meta.totalPages ?? 1)}
              onClick={() => setPage(page + 1)}
              type="button"
            >
              Tiếp
            </button>
          </span>
        </div>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm khoản thu/chi">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="cash-branch">Chi nhánh</label>
            <select
              className="input"
              id="cash-branch"
              onChange={(event) => setForm({ ...form, branchId: event.target.value })}
              value={form.branchId}
            >
              <option value="">Chọn chi nhánh</option>
              {branches.data?.data.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {String(branch.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cash-type">Loại</label>
            <select
              className="input"
              id="cash-type"
              onChange={(event) => setForm({ ...form, type: event.target.value })}
              value={form.type}
            >
              <option value="INCOME">Thu</option>
              <option value="EXPENSE">Chi</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="cash-category">Hạng mục</label>
            <input
              className="input"
              id="cash-category"
              onChange={(event) => setForm({ ...form, category: event.target.value })}
              value={form.category}
            />
          </div>
          <div className="field">
            <label htmlFor="cash-amount">Số tiền</label>
            <input
              className="input"
              id="cash-amount"
              min="0.01"
              onChange={(event) => setForm({ ...form, amount: event.target.value })}
              type="number"
              value={form.amount}
            />
          </div>
          <div className="field">
            <label htmlFor="cash-method">Phương thức</label>
            <select
              className="input"
              id="cash-method"
              onChange={(event) => setForm({ ...form, method: event.target.value })}
              value={form.method}
            >
              <option value="CASH">Tiền mặt</option>
              <option value="BANK_TRANSFER">Chuyển khoản</option>
              <option value="CARD">Thẻ</option>
              <option value="E_WALLET">Ví điện tử</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="cash-note">Ghi chú</label>
            <input
              className="input"
              id="cash-note"
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              value={form.note}
            />
          </div>
        </div>
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.branchId ||
              !form.category.trim() ||
              Number(form.amount) <= 0 ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu giao dịch
          </button>
        </div>
      </Modal>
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
