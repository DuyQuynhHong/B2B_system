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
  discountAmount: string;
  promotionDiscountAmount: string;
  roundingAdjustment?: string;
  taxAmount: string;
  paymentReference?: string | null;
  store?: {
    businessName: string;
    branchName: string;
    address: string | null;
    phone: string | null;
    taxCode: string | null;
  };
  taxes?: { rate: string; base: string; tax: string }[];
  items: {
    id: string;
    itemName: string;
    quantity: string;
    unit: string;
    unitPrice: string;
    taxRate: string;
    taxAmount: string;
    lineTotal: string;
  }[];
}

export interface ReceiptData {
  order: ReceiptOrder;
  branch: string;
  seller: string;
  customer: string;
}

const formatNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const number = (value: string | number) => formatNumber.format(Number(value));
const money = (value: string | number) => `${number(value)} đ`;

export function printReceipt(content: HTMLElement) {
  printHtml(
    `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Hóa đơn bán hàng</title><style>body{font:14px system-ui;padding:16px}header,footer{text-align:center}table{width:100%;border-collapse:collapse}td,th{padding:8px;text-align:right;border-bottom:1px dashed #aaa}td:first-child,th:first-child{text-align:left}dl{display:grid;grid-template-columns:1fr auto;gap:8px;padding-block:12px;border-top:1px dashed #aaa}dd{margin:0;text-align:right}footer{border-top:1px dashed #aaa;padding-top:12px}</style><body>${content.outerHTML}</body></html>`,
  );
}

export function CounterReceipt({ data, onClose }: { data: ReceiptData; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLElement>(null);
  const { order, branch, seller, customer } = data;
  const { store } = order;
  const itemCount = order.items.reduce((total, item) => total + Number(item.quantity), 0);
  const isTransfer = order.paymentMethod === 'BANK_TRANSFER';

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
          {order.completedAt ? (
            <p>
              {new Date(order.completedAt).toLocaleString('vi-VN', {
                timeZone: 'Asia/Ho_Chi_Minh',
              })}
            </p>
          ) : null}
        </header>
        <dl>
          {store?.businessName ? (
            <>
              <dt>Cửa hàng:</dt>
              <dd>{store.businessName}</dd>
            </>
          ) : null}
          <dt>Chi nhánh:</dt>
          <dd>{store?.branchName ?? branch}</dd>
          {store?.address ? (
            <>
              <dt>Địa chỉ:</dt>
              <dd>{store.address}</dd>
            </>
          ) : null}
          {store?.taxCode ? (
            <>
              <dt>Mã số thuế:</dt>
              <dd>{store.taxCode}</dd>
            </>
          ) : null}
          {store?.phone ? (
            <>
              <dt>Điện thoại:</dt>
              <dd>{store.phone}</dd>
            </>
          ) : null}
          <dt>Thu ngân:</dt>
          <dd>{seller}</dd>
          <dt>Khách hàng:</dt>
          <dd className={styles.receiptCustomer}>{customer}</dd>
        </dl>
        <table>
          <thead>
            <tr>
              <th scope="col">Tên sản phẩm</th>
              <th scope="col">SL</th>
              <th scope="col">Đơn giá</th>
              <th scope="col">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.itemName}
                  <br />
                  <small>Thuế GTGT {number(item.taxRate ?? 0)}%</small>
                </td>
                <td>
                  {number(item.quantity)} {item.unit}
                </td>
                <td>{money(item.unitPrice)}</td>
                <td>{money(Number(item.lineTotal) - Number(item.taxAmount ?? 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className={styles.receiptSubtotal}>
          <dt>Tổng tiền hàng trước thuế ({number(itemCount)} món):</dt>
          <dd>{money(order.subtotal)}</dd>
          {Number(order.discountAmount) > 0 ? (
            <>
              <dt>Giảm giá</dt>
              <dd>−{money(order.discountAmount)}</dd>
            </>
          ) : null}
          {Number(order.promotionDiscountAmount) > 0 ? (
            <>
              <dt>Khuyến mãi</dt>
              <dd>−{money(order.promotionDiscountAmount)}</dd>
            </>
          ) : null}
          <dt>Thuế GTGT</dt>
          <dd>{money(order.taxAmount ?? 0)}</dd>
          {Number(order.roundingAdjustment) ? (
            <>
              <dt>Làm tròn</dt>
              <dd>{money(order.roundingAdjustment ?? 0)}</dd>
            </>
          ) : null}
        </dl>
        <dl className={styles.receiptTotals}>
          <dt>Khách cần trả:</dt>
          <dd>{money(order.totalAmount)}</dd>
          <dt>Đã thanh toán</dt>
          <dd>{money(order.totalAmount)}</dd>
          {order.paymentReference ? (
            <>
              <dt>Mã giao dịch:</dt>
              <dd>{order.paymentReference}</dd>
            </>
          ) : null}
          <dt>Khách thanh toán ({isTransfer ? 'Chuyển khoản QR' : 'Tiền mặt'}):</dt>
          <dd>{money(order.receivedAmount)}</dd>
          {!isTransfer ? (
            <>
              <dt>Tiền thừa trả khách:</dt>
              <dd>{money(order.changeAmount)}</dd>
            </>
          ) : null}
        </dl>
        {order.taxes?.length ? (
          <table aria-label="Chi tiết thuế GTGT">
            <thead>
              <tr>
                <th scope="col">Thuế suất</th>
                <th scope="col">Giá trị trước thuế</th>
                <th scope="col">Tiền thuế</th>
              </tr>
            </thead>
            <tbody>
              {order.taxes.map(({ rate, base, tax }) => (
                <tr key={rate}>
                  <td>{number(rate)}%</td>
                  <td>{money(base)}</td>
                  <td>{money(tax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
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
