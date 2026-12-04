'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { MoneyInput } from '@/components/ui/money-input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Banknote } from 'lucide-react';
import { useRef, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/auth.store';
import { ApiError } from '@/lib/api/api-error';
import {
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

import styles from './suppliers.module.css';

const ledgerTypes = { OPENING: 'Số dư đầu', PURCHASE: 'Phát sinh nợ', PAYMENT: 'Thanh toán' };
const currency = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const ledgerDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatSupplierDebt(value: unknown) {
  return `${currency.format(Number(value ?? 0))} ₫`;
}

interface SupplierDebtDialogProps {
  supplier: RetailRecord;
  mode: 'ledger' | 'payment';
  onClose: () => void;
  onPaid: () => Promise<void>;
}

export function SupplierDebtDialog({ supplier, mode, onClose, onPaid }: SupplierDebtDialogProps) {
  const user = useAuthStore((state) => state.session?.user);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [amount, setAmount] = useState('');
  const [fund, setFund] = useState(user?.branchId ? `BRANCH:${user.branchId}` : 'SHOP');
  const [note, setNote] = useState('');
  const lastAttempt = useRef<{ payload: string; key: string }>(null);
  const supplierPath = `/suppliers/${encodeURIComponent(supplier.id)}`;
  const ledger = useQuery({
    queryKey: ['supplier-ledger', user?.businessId, supplier.id, page, filter],
    queryFn: () => {
      const params = new URLSearchParams();

      if (page > 1) {
        params.set('page', String(page));
      }

      if (filter) {
        params.set('type', filter);
      }

      return getResource<{
        data: RetailRecord[];
        meta: { total: number; totalPages: number };
        currentDebt: string;
      }>(`${supplierPath}/ledger${params.size ? `?${params}` : ''}`);
    },
  });
  const branches = useQuery({
    queryKey: ['lookup', 'branches', user?.businessId],
    queryFn: () => listResource('branches', { limit: 100 }),
    enabled: mode === 'payment' && Boolean(user?.permissions.includes('branches.read')),
  });
  const warehouses = useQuery({
    queryKey: ['lookup', 'warehouses', user?.businessId],
    queryFn: () => listResource('warehouses', { limit: 100 }),
    enabled: mode === 'payment' && Boolean(user?.permissions.includes('warehouses.read')),
  });
  const currentDebt = String(ledger.data?.currentDebt ?? supplier.currentDebt ?? '0');
  const validAmount =
    /^\d+(\.\d{1,4})?$/.test(amount) && Number(amount) > 0 && Number(amount) <= Number(currentDebt);
  const pay = useMutation({
    mutationFn: () => {
      const [source, locationId] = fund.split(':');
      const body = {
        source,
        branchId: source === 'BRANCH' ? locationId : undefined,
        warehouseId: source === 'WAREHOUSE' ? locationId : undefined,
        amount,
        note: note.trim() || undefined,
      };
      const payload = JSON.stringify(body);

      if (lastAttempt.current?.payload !== payload) {
        lastAttempt.current = { payload, key: crypto.randomUUID() };
      }

      return postResourceAction(`${supplierPath}/payments`, {
        ...body,
        idempotencyKey: lastAttempt.current.key,
      });
    },
    onSuccess: onPaid,
  });

  return (
    <Modal
      className={mode === 'ledger' ? styles.debtLedgerModal : styles.debtPaymentModal}
      description={
        mode === 'ledger'
          ? 'Các giao dịch được sắp xếp từ mới đến cũ.'
          : 'Thanh toán công nợ bằng tiền mặt cho nhà cung cấp.'
      }
      onClose={() => {
        if (!pay.isPending) {
          onClose();
        }
      }}
      open
      title={
        mode === 'ledger' ? `Sổ công nợ - ${String(supplier.name ?? '—')}` : 'Thanh toán công nợ'
      }
    >
      {mode === 'ledger' ? (
        <div className={styles.debtSummary}>
          <span>Công nợ hiện tại</span>
          <strong className={styles.debtPill}>{formatSupplierDebt(currentDebt)}</strong>
          <select
            aria-label="Loại biến động công nợ"
            className="input"
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
            }}
            value={filter}
          >
            <option value="">Tất cả loại</option>
            {Object.entries(ledgerTypes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <dl className={styles.paymentSummary}>
          <dt>Nhà cung cấp</dt>
          <dd>{String(supplier.name ?? '—')}</dd>
          <dt>Công nợ hiện tại</dt>
          <dd>
            <strong className={styles.debtPill}>{formatSupplierDebt(currentDebt)}</strong>
          </dd>
        </dl>
      )}
      {mode === 'ledger' ? (
        <>
          {ledger.isPending ? <p role="status">Đang tải sổ công nợ…</p> : null}
          {ledger.isError ? (
            <p role="alert">
              {ledger.error instanceof ApiError && ledger.error.details.length > 0
                ? ledger.error.details.join(', ')
                : ledger.error.message}
            </p>
          ) : null}
          {ledger.data ? (
            <>
              <div className={`table-scroll ${styles.ledgerTable}`}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Loại</th>
                      <th>Số tiền</th>
                      <th>Dư sau</th>
                      <th>Chứng từ</th>
                      <th>Người làm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.data.data.map((entry) => (
                      <tr key={entry.id}>
                        <td>{ledgerDate.format(new Date(String(entry.createdAt)))}</td>
                        <td>
                          <span className={styles.ledgerType}>
                            {ledgerTypes[entry.type as keyof typeof ledgerTypes] ?? '—'}
                          </span>
                        </td>
                        <td
                          className={
                            Number(entry.amount) < 0 ? styles.ledgerPayment : styles.debtBalance
                          }
                        >
                          {Number(entry.amount) > 0 ? '+' : ''}
                          {formatSupplierDebt(entry.amount)}
                        </td>
                        <td>{formatSupplierDebt(entry.balanceAfter)}</td>
                        <td>
                          {entry.referenceType === 'PURCHASE'
                            ? 'Phiếu nhập hàng'
                            : entry.type === 'PAYMENT'
                              ? `Phiếu chi${entry.referenceCode ? ` ${String(entry.referenceCode)}` : ''}`
                              : '—'}
                        </td>
                        <td>{String(entry.creatorName ?? '—')}</td>
                      </tr>
                    ))}
                    {ledger.data.data.length === 0 ? (
                      <tr>
                        <td colSpan={6}>Không có giao dịch công nợ.</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <div className={styles.debtPagination}>
                <span>{ledger.data.meta.total} dòng</span>
                <button
                  className="btn"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  type="button"
                >
                  Trước
                </button>
                <span>
                  Trang {page}/{Math.max(1, ledger.data.meta.totalPages)}
                </span>
                <button
                  className="btn"
                  disabled={page >= ledger.data.meta.totalPages}
                  onClick={() => setPage(page + 1)}
                  type="button"
                >
                  Tiếp
                </button>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <form
          className={styles.debtPaymentForm}
          onSubmit={(event) => {
            event.preventDefault();

            if (fund && validAmount && !pay.isPending) {
              pay.mutate();
            }
          }}
        >
          <label className="field">
            <span>
              Số tiền thanh toán <span className="text-error-text">*</span>
            </span>
            <span className={styles.paymentAmount}>
              <MoneyInput
                className="input"
                max={currentDebt}
                onValueChange={(rawValue) => setAmount(rawValue)}
                placeholder="VD: 5000000"
                required
                value={amount}
              />
              <span aria-hidden="true">₫</span>
            </span>
          </label>
          <div className="flex gap-2">
            <button
              className="btn"
              onClick={() => setAmount((Number(currentDebt) / 2).toFixed(4))}
              type="button"
            >
              50%
            </button>
            <button className="btn" onClick={() => setAmount(currentDebt)} type="button">
              Toàn bộ
            </button>
          </div>
          <div className="field">
            <strong>Phương thức thanh toán</strong>
            <div className={styles.paymentMethod}>
              <Banknote aria-hidden="true" size={16} /> Tiền mặt
            </div>
          </div>
          <label className="field">
            <span>
              Trả từ két
              <RequiredMark />
            </span>
            <select
              className="input"
              onChange={(event) => setFund(event.target.value)}
              required
              value={fund}
            >
              {!user?.branchId ? <option value="SHOP">Quỹ chủ shop (mặc định)</option> : null}
              {user?.branchId &&
              !branches.data?.data.some((branch) => branch.id === user.branchId) ? (
                <option value={`BRANCH:${user.branchId}`}>Két chi nhánh hiện tại</option>
              ) : null}
              {(branches.data?.data ?? []).map((branch) => (
                <option key={branch.id} value={`BRANCH:${branch.id}`}>
                  Két Chi nhánh {String(branch.name ?? branch.code ?? branch.id)}
                </option>
              ))}
              {(warehouses.data?.data ?? []).map((warehouse) => (
                <option key={warehouse.id} value={`WAREHOUSE:${warehouse.id}`}>
                  Két Kho {String(warehouse.name ?? warehouse.code ?? warehouse.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Ghi chú
            <span className={styles.paymentNote}>
              <span aria-hidden="true" className="input">
                {note}
                {'\u200b'}
              </span>
              <textarea
                className="input"
                maxLength={2000}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ghi chú kèm theo thanh toán (tùy chọn)"
                rows={1}
                value={note}
              />
            </span>
          </label>
          {branches.isError ? <p role="alert">{branches.error.message}</p> : null}
          {warehouses.isError ? <p role="alert">{warehouses.error.message}</p> : null}
          {pay.isError ? <p role="alert">{pay.error.message}</p> : null}
          <div className="modal-footer">
            <button className="btn" disabled={pay.isPending} onClick={onClose} type="button">
              Hủy
            </button>
            <button
              className="btn btn-primary"
              disabled={pay.isPending || !fund || !validAmount}
              type="submit"
            >
              {pay.isPending ? 'Đang xử lý…' : 'Xác nhận thanh toán'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
