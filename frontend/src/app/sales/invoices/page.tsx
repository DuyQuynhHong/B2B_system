'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, FileText, Search } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';

import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

type Invoice = RetailRecord & {
  buyerSnapshot?: Record<string, unknown>;
  sellerSnapshot?: Record<string, unknown>;
  itemsSnapshot?: RetailRecord[];
};

const money = (value: unknown) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;
const label = (value: unknown) => String(value ?? '—');
const paymentLabel = (value: unknown) =>
  (
    ({
      CASH: 'Tiền mặt',
      BANK_TRANSFER: 'Chuyển khoản',
      CARD: 'Thẻ',
      E_WALLET: 'Ví điện tử',
    }) as Record<string, string>
  )[String(value)] ?? label(value);

function InvoiceDetail({ invoice, onIssue }: { invoice: Invoice; onIssue: () => void }) {
  const [tab, setTab] = useState<'products' | 'customer'>('products');
  const order = useQuery({
    queryKey: ['invoice-order', invoice.orderId],
    queryFn: () =>
      getResource<RetailRecord>(`/orders/${encodeURIComponent(label(invoice.orderId))}`),
    enabled: Boolean(invoice.orderId),
  });
  const items = Array.isArray(invoice.itemsSnapshot) ? invoice.itemsSnapshot : [];

  return (
    <div className="invoice-detail">
      <div className="invoice-tabs">
        <button
          className={tab === 'products' ? 'active' : ''}
          onClick={() => setTab('products')}
          type="button"
        >
          Danh sách sản phẩm
        </button>
        <button
          className={tab === 'customer' ? 'active' : ''}
          onClick={() => setTab('customer')}
          type="button"
        >
          Thông tin khách hàng & Thanh toán
        </button>
      </div>
      {tab === 'products' ? (
        <>
          <h3>Danh sách sản phẩm ({items.length})</h3>
          <table className="invoice-items">
            <thead>
              <tr>
                <th>#</th>
                <th>Tên hàng hóa</th>
                <th>Số lượng</th>
                <th>Đơn giá</th>
                <th>Giảm giá</th>
                <th>Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.id ?? index}>
                  <td>{index + 1}</td>
                  <td>
                    {label(
                      item.itemName ??
                        item.name ??
                        item.productName ??
                        item.productId ??
                        item.comboId,
                    )}
                  </td>
                  <td>{label(item.quantity)}</td>
                  <td>{money(item.unitPrice)}</td>
                  <td>{money(item.discountAmount)}</td>
                  <td>{money(item.lineTotal)}</td>
                </tr>
              ))}
              <tr className="invoice-total">
                <td colSpan={2}>Tổng tiền hàng</td>
                <td>{items.reduce((sum, item) => sum + Number(item.quantity ?? 0), 0)}</td>
                <td colSpan={2} />
                <td>{money(invoice.totalAmount)}</td>
              </tr>
            </tbody>
          </table>
        </>
      ) : (
        <div className="invoice-info">
          <span>Khách hàng</span>
          <strong>{label(invoice.buyerSnapshot?.name ?? invoice.buyerSnapshot?.fullName)}</strong>
          <span>Số điện thoại</span>
          <strong>{label(invoice.buyerSnapshot?.phone)}</strong>
          <span>Người bán</span>
          <strong>{label(invoice.sellerSnapshot?.name)}</strong>
          <span>Đơn hàng</span>
          <strong>{label(order.data?.code)}</strong>
          <span>Tổng tiền</span>
          <strong>{money(invoice.totalAmount)}</strong>
        </div>
      )}
      {invoice.status === 'DRAFT' ? (
        <div className="invoice-detail-actions">
          <button className="btn btn-primary" onClick={onIssue} type="button">
            Phát hành hóa đơn
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function InvoicesPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState('');
  const [showColumns, setShowColumns] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const issue = useMutation({
    mutationFn: (id: string) => postResourceAction(`/invoices/${encodeURIComponent(id)}/issue`, {}),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
  const invoices = useQuery({
    queryKey: ['invoices', keyword, status, paymentMethod, fulfillmentType, page, pageSize],
    queryFn: () =>
      listResource('invoices', {
        keyword,
        status: status || undefined,
        paymentMethod: paymentMethod || undefined,
        fulfillmentType: fulfillmentType || undefined,
        page,
        limit: pageSize,
      }),
  });
  const rows = (invoices.data?.data ?? []) as Invoice[];
  const orders = useQueries({
    queries: rows.map((invoice) => ({
      queryKey: ['invoice-order', invoice.orderId],
      queryFn: () =>
        getResource<RetailRecord>(`/orders/${encodeURIComponent(label(invoice.orderId))}`),
      enabled: Boolean(invoice.orderId),
    })),
  });
  const payments = useQueries({
    queries: rows.map((invoice) => ({
      queryKey: ['invoice-payments', invoice.orderId],
      queryFn: () =>
        listResource(`orders/${encodeURIComponent(label(invoice.orderId))}/payments`, {
          limit: 100,
        }),
      enabled: Boolean(invoice.orderId),
    })),
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hóa đơn">
      <div className="orders-list-page invoices-page">
        <header className="orders-list-heading">
          <nav aria-label="Đường dẫn" className="orders-list-breadcrumb">
            <Link href={appRoutes.dashboard}>Trang chủ</Link>
            <ChevronRight aria-hidden="true" />
            <Link href={appRoutes.orders}>Đơn hàng</Link>
            <ChevronRight aria-hidden="true" />
            <strong>Hóa đơn</strong>
          </nav>
          <div className="orders-list-title-row">
            <div>
              <h1>Quản lý Hóa đơn</h1>
              <p>Xem chi tiết, tìm kiếm và xuất dữ liệu hóa đơn bán hàng</p>
            </div>
          </div>
        </header>
        <section className="orders-list-content">
          <div className="invoice-filters">
            <label className="orders-list-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm hóa đơn"
                placeholder="Tìm theo mã HĐ, tên, mã khách, người bán..."
                value={keyword}
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <select
              aria-label="Trạng thái"
              className="orders-list-select"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="DRAFT">Chờ xuất</option>
              <option value="ISSUED">Đã xuất</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>
            <select
              aria-label="Phương thức"
              className="orders-list-select"
              value={paymentMethod}
              onChange={(event) => {
                setPaymentMethod(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả phương thức</option>
              <option value="CASH">Tiền mặt</option>
              <option value="BANK_TRANSFER">Chuyển khoản</option>
            </select>
            <select
              aria-label="Hình thức giao"
              className="orders-list-select"
              value={fulfillmentType}
              onChange={(event) => {
                setFulfillmentType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả hình thức giao</option>
              <option value="DELIVERY">Giao tận nơi</option>
              <option value="PICKUP">Khách tới lấy</option>
            </select>
            <button
              className="invoice-column-button"
              onClick={() => setShowColumns(!showColumns)}
              type="button"
            >
              Hiển thị cột
            </button>
          </div>
          {showColumns ? (
            <p className="invoice-column-note">Đã ẩn các cột phụ. Bấm lại để hiện đầy đủ.</p>
          ) : null}
          {invoices.isError ? (
            <p className="error-block" role="alert">
              {invoices.error.message}
            </p>
          ) : null}
          <div className="orders-list-table-wrap invoice-table-wrap">
            <table className={`orders-list-table invoice-table ${showColumns ? 'compact' : ''}`}>
              <thead>
                <tr>
                  <th>
                    <input aria-label="Chọn tất cả" type="checkbox" />
                  </th>
                  <th>Mã hóa đơn</th>
                  <th>Thời gian</th>
                  <th>Mã khách hàng</th>
                  <th>Khách hàng</th>
                  <th>Người bán</th>
                  <th>Tổng tiền hàng</th>
                  <th>Khách đã trả</th>
                  <th>Hình thức giao</th>
                  <th>Thanh toán</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((invoice, index) => {
                  const expanded = expandedId === invoice.id;
                  const buyer = invoice.buyerSnapshot ?? {};
                  const seller = invoice.sellerSnapshot ?? {};
                  const order = orders[index]?.data;
                  const completedPayments =
                    payments[index]?.data?.data.filter(
                      (payment) => payment.status === 'COMPLETED',
                    ) ?? [];
                  const paidAmount = completedPayments.reduce(
                    (sum, payment) => sum + Number(payment.amount ?? 0),
                    0,
                  );

                  return (
                    <Fragment key={invoice.id}>
                      <tr
                        className={expanded ? 'invoice-row expanded' : 'invoice-row'}
                        onClick={() => setExpandedId(expanded ? null : invoice.id)}
                      >
                        <td onClick={(event) => event.stopPropagation()}>
                          <input
                            aria-label={`Chọn hóa đơn ${label(invoice.invoiceNo)}`}
                            type="checkbox"
                          />
                        </td>
                        <td>
                          <button className="invoice-code" type="button">
                            {label(invoice.invoiceNo)}
                          </button>
                        </td>
                        <td>
                          {invoice.createdAt
                            ? new Date(String(invoice.createdAt)).toLocaleString('vi-VN')
                            : '—'}
                        </td>
                        <td>{label(buyer.code)}</td>
                        <td>
                          {label(buyer.name ?? buyer.fullName)}
                          <small>{label(buyer.phone)}</small>
                        </td>
                        <td>{label(seller.name)}</td>
                        <td>
                          <strong>{money(invoice.totalAmount)}</strong>
                        </td>
                        <td>{paidAmount ? money(paidAmount) : '—'}</td>
                        <td>
                          {order?.fulfillmentType === 'PICKUP'
                            ? 'Khách tới lấy'
                            : order
                              ? 'Giao tận nơi'
                              : '—'}
                        </td>
                        <td>
                          {completedPayments.length
                            ? paymentLabel(completedPayments[0]?.method)
                            : '—'}
                        </td>
                        <td>
                          <span className="invoice-status">
                            {invoice.status === 'DRAFT'
                              ? 'Chờ xuất'
                              : invoice.status === 'ISSUED'
                                ? 'Đã xuất'
                                : 'Đã hủy'}
                          </span>
                        </td>
                        <td>
                          <ChevronRight
                            className={expanded ? 'invoice-chevron expanded' : 'invoice-chevron'}
                          />
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="invoice-detail-row">
                          <td colSpan={12}>
                            <InvoiceDetail
                              invoice={invoice}
                              onIssue={() => issue.mutate(invoice.id)}
                            />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {!invoices.isLoading && rows.length === 0 ? (
              <div className="orders-list-state">
                <FileText aria-hidden="true" />
                <strong>Không có hóa đơn</strong>
                <span>Chưa có hóa đơn nào phù hợp với bộ lọc hiện tại</span>
              </div>
            ) : null}
          </div>
        </section>
        <PaginationFooter
          ariaLabel="Phân trang hóa đơn"
          className="orders-list-pagination"
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          total={invoices.data?.meta.total ?? 0}
          totalPages={invoices.data?.meta.totalPages ?? 1}
          totalLabel="hóa đơn"
          showRange
        />
      </div>
    </ProtectedAuthShell>
  );
}
