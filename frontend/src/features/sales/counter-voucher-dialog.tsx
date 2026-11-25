import { Check, Layers, Store, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export interface PosVoucher {
  id: string;
  name: string;
  branchSpecific: boolean;
  allowStacking: boolean;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: string;
  maxDiscountAmount: string | null;
  minOrderAmount: string;
  reason: string | null;
}

import styles from './counter-sale.module.css';

const formatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

export function CounterVoucherDialog({
  vouchers,
  selected,
  loading,
  error,
  onClose,
  onConfirm,
}: {
  vouchers: PosVoucher[];
  selected: string[];
  loading: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (ids: string[]) => void;
}) {
  const [choices, setChoices] = useState(selected);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;

    element?.showModal();

    return () => element?.close();
  }, []);

  return (
    <dialog
      aria-labelledby={titleId}
      className={`${styles.customerDialog} ${styles.voucherDialog}`}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();

        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      ref={dialog}
    >
      <header>
        <h2 id={titleId}>Gán giảm giá</h2>
        <button className={styles.iconButton} aria-label="Đóng" onClick={onClose} type="button">
          <X aria-hidden size={17} />
        </button>
      </header>
      <p className={styles.muted}>Chọn tối đa hai khuyến mãi nếu cả hai được phép cộng dồn.</p>
      <div
        aria-label="Danh sách khuyến mãi"
        className={styles.voucherList}
        role="region"
        tabIndex={0}
      >
        {loading ? <p role="status">Đang kiểm tra khuyến mãi…</p> : null}
        {error ? (
          <p className={styles.customerError} role="alert">
            {error}
          </p>
        ) : null}
        {!loading && !error
          ? [true, false].map((branchSpecific) => {
              const group = vouchers.filter((voucher) => voucher.branchSpecific === branchSpecific);
              const Icon = branchSpecific ? Store : Layers;

              return (
                <section className={styles.voucherGroup} key={String(branchSpecific)}>
                  <h3>
                    <Icon aria-hidden size={16} />{' '}
                    {branchSpecific ? 'Khuyến mãi chi nhánh' : 'Khuyến mãi toàn hệ thống'}
                  </h3>
                  {!group.length ? <p className={styles.muted}>Không có khuyến mãi.</p> : null}
                  {group.map((voucher) => {
                    const checked = choices.includes(voucher.id);
                    const canStack =
                      voucher.allowStacking &&
                      choices.every((id) =>
                        vouchers.some((item) => item.id === id && item.allowStacking),
                      );
                    const blocked =
                      !checked && (choices.length >= 2 || (choices.length === 1 && !canStack));
                    const reason =
                      voucher.reason ??
                      (blocked ? 'Không thể cộng dồn với lựa chọn hiện tại.' : null);
                    const discount = formatter.format(Number(voucher.discountValue));
                    const maximum = voucher.maxDiscountAmount
                      ? ` (tối đa ${formatter.format(Number(voucher.maxDiscountAmount))} đ)`
                      : '';

                    return (
                      <button
                        aria-pressed={checked}
                        className={styles.voucherOption}
                        disabled={Boolean(reason && !checked)}
                        key={voucher.id}
                        onClick={() =>
                          setChoices((current) =>
                            checked
                              ? current.filter((id) => id !== voucher.id)
                              : [...current, voucher.id],
                          )
                        }
                        type="button"
                      >
                        <strong>{voucher.name}</strong>
                        <small>
                          Giảm {discount}
                          {voucher.discountType === 'PERCENTAGE' ? `%${maximum}` : ' đ'} · Đơn tối
                          thiểu {formatter.format(Number(voucher.minOrderAmount))} đ
                        </small>
                        {reason ? <small className={styles.voucherReason}>{reason}</small> : null}
                        {checked ? (
                          <Check className={styles.voucherCheck} aria-hidden size={17} />
                        ) : null}
                      </button>
                    );
                  })}
                </section>
              );
            })
          : null}
      </div>
      <footer>
        <button className={styles.control} onClick={() => onConfirm([])} type="button">
          Bỏ chọn
        </button>
        <button
          className={styles.saveCustomer}
          disabled={
            loading ||
            Boolean(error) ||
            choices.some((id) => !vouchers.some((voucher) => voucher.id === id && !voucher.reason))
          }
          onClick={() => onConfirm(choices)}
          type="button"
        >
          Xác nhận
        </button>
      </footer>
    </dialog>
  );
}
