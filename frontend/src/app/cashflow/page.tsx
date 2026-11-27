'use client';

import { MoneyInput } from '@/components/ui/money-input';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { createResource, listResource } from '@/features/workspace/retail.api';
import { apiEndpoints } from '@/lib/api/endpoints';
import { useApiQuery } from '@/lib/api/use-api';
import { appRoutes } from '@/lib/routes';

interface CashflowData {
  income: string;
  expense: string;
  net: string;
}

const categoryOptions = [
  { value: '', label: 'Tất cả hạng mục' },
  { value: 'order_collection', label: 'Thu tiền đơn hàng' },
  { value: 'order_refund', label: 'Hoàn tiền đơn hàng' },
  { value: 'customer_change', label: 'Tiền thối cho khách' },
  { value: 'supplier_payment', label: 'Trả nhà cung cấp' },
  { value: 'unassigned_order', label: 'Tiền về chưa gắn đơn' },
  { value: 'unassigned_refund', label: 'Hoàn tiền chưa gắn đơn' },
];

export default function CashflowPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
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
    queryKey: ['cashbook', 'entries', page, pageSize, dateRange, type, source],
    queryFn: () =>
      listResource('cashbook', {
        page,
        limit: pageSize,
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
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <Link href={appRoutes.reports}>Báo cáo</Link>
          <span aria-hidden="true">›</span>
          Sổ thu chi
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
          <SearchFilter
            ariaLabel="Khoảng thời gian"
            onChange={(value) => {
              setDateRange(value);
              setPage(1);
            }}
            options={[
              { value: '7', label: '7 ngày qua' },
              { value: '30', label: '30 ngày qua' },
              { value: '90', label: '90 ngày qua' },
              { value: '12m', label: '12 tháng qua' },
            ]}
            triggerClassName="ikiot-filter"
            value={dateRange}
          />
          <SearchFilter
            ariaLabel="Loại giao dịch"
            onChange={(value) => {
              setType(value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'Tất cả loại' },
              { value: 'INCOME', label: 'Tiền vào' },
              { value: 'EXPENSE', label: 'Tiền ra' },
            ]}
            triggerClassName="ikiot-filter"
            value={type}
          />
          <SearchFilter
            ariaLabel="Nguồn giao dịch"
            onChange={(value) => {
              setSource(value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'Tất cả nguồn' },
              { value: 'sales', label: 'Bán hàng' },
              { value: 'supplier', label: 'Nhà cung cấp' },
            ]}
            triggerClassName="ikiot-filter"
            value={source}
          />
          <SearchFilter
            ariaLabel="Hạng mục"
            onChange={setCategory}
            options={categoryOptions}
            triggerClassName="ikiot-filter"
            value={category}
          />
          <SearchFilter
            ariaLabel="Quỹ"
            onChange={setFund}
            options={[
              { value: '', label: 'Tất cả quỹ' },
              { value: 'cash', label: 'Két' },
              { value: 'owner', label: 'Quỹ chủ' },
              { value: 'bank', label: 'Ngân hàng' },
            ]}
            triggerClassName="ikiot-filter"
            value={fund}
          />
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
                  <th className="cashflow-note">Nội dung</th>
                  <th className="cashflow-reference">Mã tham chiếu</th>
                  <th>Địa điểm</th>
                  <th>Phương thức</th>
                  <th>Số tiền</th>
                </tr>
              </thead>
              <tbody>
                {entriesQuery.data?.data.map((entry) => {
                  const time = new Date(String(entry.occurredAt));
                  const category = String(entry.category ?? '');
                  const categoryLabel = categoryOptions.find(
                    (item) => category && item.value === category,
                  )?.label;
                  const method = String(entry.method ?? '');
                  const methodLabel =
                    method === 'CASH'
                      ? 'Tiền mặt'
                      : method === 'BANK_TRANSFER'
                        ? 'Chuyển khoản'
                        : method;

                  return (
                    <tr key={entry.id}>
                      <td>
                        {Number.isFinite(time.getTime()) ? (
                          <time className="cashflow-time" dateTime={time.toISOString()}>
                            <span>{time.toLocaleDateString('vi-VN')}</span>
                            <small className="text-muted">{time.toLocaleTimeString('vi-VN')}</small>
                          </time>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{entry.type === 'INCOME' ? 'Thu' : 'Chi'}</td>
                      <td className="cashflow-text">{categoryLabel ?? (category || '—')}</td>
                      <td>—</td>
                      <td className="cashflow-text">{String(entry.note ?? '—')}</td>
                      <td className="cashflow-text">{String(entry.code ?? '—')}</td>
                      <td>—</td>
                      <td className="cashflow-text">{methodLabel || '—'}</td>
                      <td>
                        <strong>{money(String(entry.amount ?? 0))}</strong>
                      </td>
                    </tr>
                  );
                })}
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
        <PaginationFooter
          isLoading={entriesQuery.isFetching}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          total={entriesQuery.data?.meta.total ?? 0}
          totalPages={entriesQuery.data?.meta.totalPages ?? 1}
        />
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
            <MoneyInput
              className="input"
              id="cash-amount"
              onValueChange={(rawValue) => setForm({ ...form, amount: rawValue })}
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
