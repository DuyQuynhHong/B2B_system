'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  CreditCard,
  FileText,
  Package,
  Printer,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Fragment, useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { SalesTable } from '@/components/ui/sales-table';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useAuthStore } from '@/features/auth/auth.store';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { apiClient } from '@/lib/api/client';
import { printHtml } from '@/lib/print-html';
import { appRoutes } from '@/lib/routes';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

type Invoice = RetailRecord & {
  buyerSnapshot?: Record<string, unknown>;
  sellerSnapshot?: Record<string, unknown>;
  itemsSnapshot?: RetailRecord[];
  orderSummary?: {
    code: string;
    customerId?: string | null;
    channel: string;
    fulfillmentType: string;
    users: { fullName: string; email: string | null; roles: { name: string } };
    payments: {
      method: string;
      amount: string;
      receivedAmount: string | null;
      changeAmount: string | null;
    }[];
  };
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

function buyerDetails(invoice: Invoice) {
  return invoice.orderSummary?.channel === 'POS' && !invoice.orderSummary.customerId
    ? { code: 'KH_VANGLAI', name: 'Khách vãng lai', fullName: null, phone: null, gender: 'OTHER' }
    : (invoice.buyerSnapshot ?? {});
}

function paymentSummary(invoice: Invoice) {
  const payments = invoice.orderSummary?.payments ?? [];

  return {
    method: [...new Set(payments.map((payment) => paymentLabel(payment.method)))].join(', ') || '—',
    paid: payments.reduce(
      (sum, payment) => sum + Number(payment.receivedAmount ?? payment.amount),
      0,
    ),
    change: payments.reduce((sum, payment) => sum + Number(payment.changeAmount ?? 0), 0),
  };
}

function InvoiceDetail({ invoice, onIssue }: { invoice: Invoice; onIssue?: () => void }) {
  const [tab, setTab] = useState<'products' | 'customer'>('products');
  const buyer = buyerDetails(invoice);
  const seller = invoice.orderSummary?.users;
  const payment = paymentSummary(invoice);
  const gender = ({ MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as Record<string, string>)[
    String(buyer.gender).toUpperCase()
  ];
  const items = Array.isArray(invoice.itemsSnapshot) ? invoice.itemsSnapshot : [];

  return (
    <div className="invoice-detail">
      <div className="invoice-tabs">
        <button aria-pressed={tab === 'products'} onClick={() => setTab('products')} type="button">
          Danh sách sản phẩm
        </button>
        <button aria-pressed={tab === 'customer'} onClick={() => setTab('customer')} type="button">
          Thông tin khách hàng & Thanh toán
        </button>
      </div>
      {tab === 'products' ? (
        <>
          <h3 className="invoice-products-title">
            <Package aria-hidden size={16} /> Danh sách sản phẩm ({items.length})
          </h3>
          <div className="invoice-items-wrap">
            <table className="invoice-items">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Tên hàng hóa</th>
                  <th scope="col">Số lượng</th>
                  <th scope="col">Đơn giá</th>
                  <th scope="col">Giảm giá</th>
                  <th scope="col">Thành tiền</th>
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
                    <td className="invoice-item-discount">
                      {Number(item.discountAmount ?? 0) ? money(item.discountAmount) : '—'}
                    </td>
                    <td>{money(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={2} scope="row">
                    Tổng tiền hàng
                  </th>
                  <td>{items.reduce((sum, item) => sum + Number(item.quantity ?? 0), 0)}</td>
                  <td colSpan={2} />
                  <td>{money(invoice.totalAmount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      ) : (
        <div className="invoice-info-grid">
          <section className="invoice-info-card">
            <h3>
              <UserRound aria-hidden size={16} /> Thông tin khách hàng
            </h3>
            <dl className="invoice-info">
              <dt>Mã khách hàng</dt>
              <dd className="invoice-customer-code">{label(buyer.code)}</dd>
              <dt>Tên khách hàng</dt>
              <dd>{label(buyer.name ?? buyer.fullName)}</dd>
              <dt>Số điện thoại</dt>
              <dd>{label(buyer.phone)}</dd>
              <dt>Giới tính</dt>
              <dd>{label(gender)}</dd>
            </dl>
            <h3>
              <ShieldCheck aria-hidden size={16} /> Thông tin người bán
            </h3>
            <dl className="invoice-info">
              <dt>Nhân viên bán hàng</dt>
              <dd>{label(seller?.fullName ?? invoice.sellerSnapshot?.name)}</dd>
              <dt>Email nhân viên</dt>
              <dd>{label(seller?.email)}</dd>
              <dt>Chức năng</dt>
              <dd>{label(seller?.roles?.name)}</dd>
            </dl>
          </section>
          <section className="invoice-info-card invoice-payment-card">
            <h3>
              <CreditCard aria-hidden size={16} /> Thông tin thanh toán
            </h3>
            <dl className="invoice-info">
              <dt>Phương thức thanh toán</dt>
              <dd>{payment.method}</dd>
              <dt>Cần thanh toán</dt>
              <dd>{money(invoice.totalAmount)}</dd>
              <dt>Khách thanh toán</dt>
              <dd className="invoice-paid">{money(payment.paid)}</dd>
              <dt className="invoice-change">Tiền thừa trả khách</dt>
              <dd className="invoice-change">{money(payment.change)}</dd>
            </dl>
          </section>
        </div>
      )}
      {invoice.status === 'DRAFT' && onIssue ? (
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
  const workspaceFilters = useWorkspaceLocationFilters();
  const columns = useTableColumns({
    code: 'Mã hóa đơn',
    createdAt: 'Thời gian',
    customerCode: 'Mã khách hàng',
    customer: 'Khách hàng',
    seller: 'Người bán',
    total: 'Tổng tiền hàng',
    paid: 'Khách đã trả',
    fulfillment: 'Hình thức giao',
    payment: 'Thanh toán',
    status: 'Trạng thái',
    actions: 'Thao tác',
  });
  const canIssue = useAuthStore((state) =>
    state.session?.user.permissions.includes('invoices.issue'),
  );
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState('');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const issue = useMutation({
    meta: { successMessage: 'Đã phát hành hóa đơn.' },
    mutationFn: (id: string) => postResourceAction(`/invoices/${encodeURIComponent(id)}/issue`, {}),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['invoices'] });
      await client.invalidateQueries({ queryKey: ['order-detail'] });
    },
  });
  const invoices = useQuery({
    queryKey: [
      'invoices',
      workspaceFilters,
      keyword,
      status,
      paymentMethod,
      fulfillmentType,
      page,
      pageSize,
    ],
    queryFn: () =>
      listResource('invoices', {
        ...workspaceFilters,
        keyword,
        status: status || undefined,
        paymentMethod: paymentMethod || undefined,
        fulfillmentType: fulfillmentType || undefined,
        page,
        limit: pageSize,
      }),
  });
  const rows = (invoices.data?.data ?? []) as Invoice[];
  const print = useMutation({
    mutationFn: async (id: string) => {
      const html = await apiClient.get<string>(`/invoices/${encodeURIComponent(id)}/print`, {
        responseType: 'text',
      });

      printHtml(html);
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hóa đơn">
      <div className="catalog-list ikiot-inner-page staffs-page orders-list-page invoices-page">
        <CatalogListHeading
          scoped
          section="Đơn hàng"
          title="Hóa đơn"
          description="Xem chi tiết, tìm kiếm và xuất dữ liệu hóa đơn bán hàng"
          sectionHref={appRoutes.orders}
        />

        <section className="orders-list-content">
          <TableToolbar columns={columns} filtersClassName="invoice-filters catalog-list-filters">
            <label className="orders-list-search catalog-list-search">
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
              <option value="PICKUP">Lấy tại cửa hàng</option>
              <option value="TAKEAWAY">Mang về</option>
            </select>
          </TableToolbar>

          {invoices.isError || issue.isError || print.isError ? (
            <p className="error-block" role="alert">
              {invoices.error?.message ?? issue.error?.message ?? print.error?.message}
            </p>
          ) : null}
          <SalesTable
            tableClassName="invoice-table"
            className="invoice-table-wrap"
            state={
              <>
                {!invoices.isLoading && rows.length === 0 ? (
                  <div className="orders-list-state">
                    <FileText aria-hidden="true" />
                    <strong>Không có hóa đơn</strong>
                    <span>Chưa có hóa đơn nào phù hợp với bộ lọc hiện tại</span>
                  </div>
                ) : null}
              </>
            }
          >
            <thead>
              <tr>
                <th>
                  <input aria-label="Chọn tất cả" type="checkbox" />
                </th>
                <th {...columns.cell('code')}>{columns.label('code')}</th>
                <th {...columns.cell('createdAt')}>{columns.label('createdAt')}</th>
                <th {...columns.cell('customerCode')}>{columns.label('customerCode')}</th>
                <th {...columns.cell('customer')}>{columns.label('customer')}</th>
                <th {...columns.cell('seller')}>{columns.label('seller')}</th>
                <th {...columns.cell('total')}>{columns.label('total')}</th>
                <th {...columns.cell('paid')}>{columns.label('paid')}</th>
                <th {...columns.cell('fulfillment')}>{columns.label('fulfillment')}</th>
                <th {...columns.cell('payment')}>{columns.label('payment')}</th>
                <th {...columns.cell('status')}>{columns.label('status')}</th>
                <th {...columns.cell('actions')}>{columns.label('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((invoice) => {
                const expanded = expandedId === invoice.id;
                const buyer = buyerDetails(invoice);
                const order = invoice.orderSummary;
                const payment = paymentSummary(invoice);
                const toggle = () => setExpandedId(expanded ? null : invoice.id);

                return (
                  <Fragment key={invoice.id}>
                    <DetailTableRow
                      className={expanded ? 'invoice-row expanded' : 'invoice-row'}
                      onOpen={toggle}
                    >
                      <td onClick={(event) => event.stopPropagation()}>
                        <input
                          aria-label={`Chọn hóa đơn ${label(invoice.invoiceNo)}`}
                          type="checkbox"
                        />
                      </td>
                      <td {...columns.cell('code')}>
                        <button
                          aria-expanded={expanded}
                          className="invoice-code"
                          onClick={toggle}
                          type="button"
                        >
                          {label(invoice.invoiceNo)}
                        </button>
                        {order ? <small>Đơn {order.code}</small> : null}
                      </td>
                      <td {...columns.cell('createdAt')}>
                        {invoice.createdAt
                          ? new Date(String(invoice.createdAt)).toLocaleString('vi-VN')
                          : '—'}
                      </td>
                      <td {...columns.cell('customerCode')}>{label(buyer.code)}</td>
                      <td {...columns.cell('customer')} className="invoice-party">
                        {label(buyer.name ?? buyer.fullName)}
                        <small>{label(buyer.phone)}</small>
                      </td>
                      <td {...columns.cell('seller')} className="invoice-party">
                        {label(order?.users.fullName ?? invoice.sellerSnapshot?.name)}
                      </td>
                      <td {...columns.cell('total')}>
                        <strong>{money(invoice.totalAmount)}</strong>
                      </td>
                      <td {...columns.cell('paid')}>{payment.paid ? money(payment.paid) : '—'}</td>
                      <td {...columns.cell('fulfillment')}>
                        {order?.channel === 'POS'
                          ? 'Mang về'
                          : order?.fulfillmentType === 'PICKUP'
                            ? 'Lấy tại cửa hàng'
                            : order
                              ? 'Giao tận nơi'
                              : '—'}
                      </td>
                      <td {...columns.cell('payment')}>{payment.method}</td>
                      <td {...columns.cell('status')}>
                        <span
                          className={`invoice-status ${invoice.status === 'ISSUED' ? 'issued' : ''}`}
                        >
                          {invoice.status === 'DRAFT'
                            ? 'Chờ xuất'
                            : invoice.status === 'ISSUED'
                              ? 'Đã xuất'
                              : 'Đã hủy'}
                        </span>
                      </td>
                      <td {...columns.cell('actions')}>
                        {invoice.status === 'ISSUED' ? (
                          <button
                            type="button"
                            className="invoice-print"
                            disabled={print.isPending}
                            onClick={(event) => {
                              event.stopPropagation();
                              print.mutate(invoice.id);
                            }}
                          >
                            <Printer size={14} /> In hóa đơn
                          </button>
                        ) : null}
                        <ChevronRight
                          className={expanded ? 'invoice-chevron expanded' : 'invoice-chevron'}
                        />
                      </td>
                    </DetailTableRow>
                    {expanded ? (
                      <tr className="invoice-detail-row">
                        <td colSpan={columns.span(1)}>
                          <InvoiceDetail
                            invoice={invoice}
                            onIssue={canIssue ? () => issue.mutate(invoice.id) : undefined}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </SalesTable>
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
