import { CheckCircle2, Printer, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Toast } from '@/components/ui/toast';
import { printHtml } from '@/lib/print-html';

import styles from './counter-sale.module.css';

export interface ReceiptOrder {
  code: string;
  invoiceNo: string;
  receivedAmount: string;
  changeAmount: string;
  paymentMethod?: 'CASH' | 'BANK_TRANSFER';
  completedAt?: string;
  subtotal: string;
  totalAmount: string;
  items: { id: string; itemName: string; quantity: string; unitPrice: string; lineTotal: string }[];
}

export interface ReceiptData {
  order: ReceiptOrder;
  branch: string;
  seller: string;
  customer: string;
}

const money = (value: string | number) => `${Number(value).toLocaleString('vi-VN')} đ`;

export function printReceipt(content: HTMLElement) {
  printHtml(
    `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Hóa đơn bán hàng</title><style>body{font:14px system-ui;padding:16px}header,footer{text-align:center}table{width:100%;border-collapse:collapse}td,th{padding:8px;text-align:right;border-bottom:1px dashed #aaa}td:first-child,th:first-child{text-align:left}dl{display:grid;grid-template-columns:1fr auto;gap:8px;padding-block:12px;border-top:1px dashed #aaa}dd{margin:0;text-align:right}footer{border-top:1px dashed #aaa;padding-top:12px}</style><body>${content.outerHTML}</body></html>`,
  );
}

export function CounterReceipt({ data, onClose }: { data: ReceiptData; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLElement>(null);
  const { order, branch, seller, customer } = data;

  useEffect(() => {
    const element = dialog.current;

    element?.showModal();

    return () => element?.close();
  }, []);

  function print() {
    if (content.current) {
      printReceipt(content.current);
    }
  }

  return (
    <dialog
      aria-labelledby="pos-receipt-title"
      className={`${styles.customerDialog} ${styles.receiptDialog}`}
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();

        if (event.key === 'F8') {
          event.preventDefault();
          print();
        }
      }}
    >
      <Toast message="Thanh toán đơn hàng thành công!" />
      <button aria-label="Đóng" className={styles.receiptClose} onClick={onClose} type="button">
        <X size={17} />
      </button>
      <header className={styles.receiptHeading}>
        <span className={styles.receiptBadge}>
          <CheckCircle2 aria-hidden size={29} />
        </span>
        <h2 id="pos-receipt-title">Thanh toán thành công!</h2>
        <p>Giao dịch đã được ghi nhận vào hệ thống</p>
      </header>
      <article
        aria-label="Biên nhận bán hàng"
        className={styles.receiptPaper}
        ref={content}
        tabIndex={0}
      >
        <header>
          <h3>HÓA ĐƠN BÁN HÀNG</h3>
          <p>{order.invoiceNo}</p>
          {order.completedAt ? <p>{new Date(order.completedAt).toLocaleString('vi-VN')}</p> : null}
        </header>
        <dl>
          <dt>Chi nhánh:</dt>
          <dd>{branch}</dd>
          <dt>Thu ngân:</dt>
          <dd>{seller}</dd>
          <dt>Khách hàng:</dt>
          <dd className={styles.receiptCustomer}>{customer}</dd>
        </dl>
        <table>
          <thead>
            <tr>
              <th>Tên sản phẩm</th>
              <th>SL</th>
              <th>Đơn giá</th>
              <th>Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td>{item.itemName}</td>
                <td>{item.quantity}</td>
                <td>{money(item.unitPrice)}</td>
                <td>{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className={styles.receiptSubtotal}>
          <dt>Tổng tiền hàng:</dt>
          <dd>{money(order.subtotal)}</dd>
        </dl>
        <dl className={styles.receiptTotals}>
          <dt>Khách cần trả:</dt>
          <dd>{money(order.totalAmount)}</dd>
          <dt>
            Khách thanh toán (
            {order.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản QR' : 'Tiền mặt'}):
          </dt>
          <dd>{money(order.receivedAmount)}</dd>
          {order.paymentMethod !== 'BANK_TRANSFER' ? (
            <>
              <dt>Tiền thừa trả khách:</dt>
              <dd>{money(order.changeAmount)}</dd>
            </>
          ) : null}
        </dl>
        <footer>Cảm ơn Quý khách, hẹn gặp lại!</footer>
      </article>
      <footer className={styles.receiptActions}>
        <button className={styles.receiptDismiss} onClick={onClose} type="button">
          Đóng
        </button>
        <button className={styles.receiptPrint} onClick={print} type="button">
          <Printer aria-hidden size={16} /> In hóa đơn (F8)
        </button>
      </footer>
    </dialog>
  );
}
