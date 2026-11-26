import { ExternalLink, QrCode, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import createQr from 'qrcode-generator';

import type { ReceiptOrder } from './counter-receipt';
import styles from './counter-sale.module.css';

export interface PayosCheckout {
  requestId: string;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REVIEW';
  amount: string;
  expiresAt: string;
  qrCode: string | null;
  checkoutUrl: string | null;
  receipt: ReceiptOrder | null;
}

function encodeQr(value: string) {
  try {
    const qr = createQr(0, 'M');

    qr.addData(value, 'Byte');
    qr.make();
    const size = qr.getModuleCount();
    const cells: string[] = [];

    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        if (qr.isDark(row, column)) {
          cells.push(`M${column + 4} ${row + 4}h1v1h-1z`);
        }
      }
    }

    return { size: size + 8, path: cells.join('') };
  } catch {
    return null;
  }
}

function PayosCountdown({ expiresAt }: { expiresAt: string }) {
  const deadline = Date.parse(expiresAt);
  const [seconds, setSeconds] = useState(() =>
    Math.max(0, Math.ceil((deadline - Date.now()) / 1000)),
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

      setSeconds(remaining);

      if (remaining === 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [deadline]);

  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');

  return (
    <p className={styles.muted}>
      Thời gian còn lại{' '}
      <strong className={styles.payosCountdown} role="timer">
        {minutes}:{remainder}
      </strong>
    </p>
  );
}

export function CounterPayosDialog({
  checkout,
  amount,
  busy,
  error,
  onRefresh,
  onCancel,
}: {
  checkout?: PayosCheckout;
  amount: string;
  busy: boolean;
  error?: string;
  onRefresh: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const qrCode = checkout?.qrCode;
  const qr = useMemo(() => (qrCode ? encodeQr(qrCode) : null), [qrCode]);

  useEffect(() => {
    const element = dialog.current;

    element?.showModal();

    return () => element?.close();
  }, []);

  return (
    <dialog
      aria-labelledby="pos-payos-title"
      className={`${styles.customerDialog} ${styles.payosDialog}`}
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header>
        <h2 id="pos-payos-title">
          <QrCode aria-hidden size={20} /> Thanh toán QR payOS
        </h2>
      </header>
      <strong className={styles.payosAmount}>
        {Number(checkout?.amount ?? amount).toLocaleString('vi-VN')} đ
      </strong>
      {qr && checkout?.status === 'PENDING' ? (
        <svg
          aria-label="Mã VietQR thanh toán"
          className={styles.payosQr}
          role="img"
          shapeRendering="crispEdges"
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          width={220}
          height={220}
        >
          <rect width={qr.size} height={qr.size} fill="white" />
          <path d={qr.path} fill="black" />
        </svg>
      ) : null}
      <p role="status">
        {checkout?.status === 'REVIEW'
          ? 'Số tiền ghi nhận cần đối soát. Chờ payOS xác nhận trước khi giao hàng.'
          : checkout?.checkoutUrl
            ? 'Đang chờ xác nhận chuyển khoản.'
            : 'Đang lấy thông tin thanh toán từ payOS.'}
      </p>
      {checkout?.checkoutUrl && checkout.status === 'PENDING' ? (
        <PayosCountdown key={checkout.expiresAt} expiresAt={checkout.expiresAt} />
      ) : null}
      {error ? (
        <p className={styles.customerError} role="alert">
          {error}
        </p>
      ) : null}
      {checkout?.checkoutUrl && checkout.status === 'PENDING' ? (
        <a href={checkout.checkoutUrl} target="_blank" rel="noreferrer">
          Mở trang thanh toán <ExternalLink aria-hidden size={14} />
        </a>
      ) : null}
      <footer>
        <button
          className={styles.control}
          disabled={busy || checkout?.status === 'REVIEW'}
          onClick={onCancel}
          type="button"
        >
          Hủy thanh toán QR
        </button>
        <button className={styles.saveCustomer} disabled={busy} onClick={onRefresh} type="button">
          <RefreshCw aria-hidden size={16} /> Kiểm tra
        </button>
      </footer>
    </dialog>
  );
}
