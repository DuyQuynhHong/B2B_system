'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { useQueries, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight, Plus, RotateCcw, Search, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { SearchFilter } from '@/components/ui/search-filter';
import { SalesTable } from '@/components/ui/sales-table';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { getOrderType, orderTypeLabels } from '@/features/sales/order-type';
import { getResource, listResource, type RetailRecord } from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

type OrderDetail = RetailRecord & {
  items?: Array<{
    id: string;
    itemCode: string;
    itemName: string;
    productId?: string | null;
    quantity: string;
    lineTotal?: string;
  }>;
};

type Delivery = RetailRecord & {
  assignedTo?: string | null;
  deliveryAddress?: string;
  recipientName?: string;
  recipientPhone?: string;
};

type Payment = RetailRecord & {
  amount?: string;
  status?: string;
};

const moneyFormat = new Intl.NumberFormat('vi-VN');
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const statusLabels: Record<string, string> = {
  DRAFT: 'Nháp',
  CONFIRMED: 'Đã xác nhận',
  PACKING: 'Đang đóng gói',
  READY_TO_DELIVER: 'Sẵn sàng giao',
  DELIVERING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

const statusOptions = [
  'Tất cả trạng thái',
  'Chờ xác nhận',
  'Xác nhận',
  'Đóng đơn',
  'ĐVVC đã lấy hàng',
  'Đang vận chuyển',
  'Đã nhận hàng',
  'Hoàn thành',
  'Đã hủy',
  'Đã hoàn',
];
const priorityOptions = ['Mọi mức ưu tiên', 'Bình thường', 'Cao', 'Gấp'];
const fulfillmentOptions = ['Mọi hình thức', ...Object.values(orderTypeLabels)];
const stockOptions = ['Mọi tình trạng hàng', 'Đủ hàng', 'Thiếu một phần', 'Hết hàng'];
const paymentOptions = ['Mọi tình trạng tiền', 'Chờ nộp tiền', 'Đã nộp tiền'];
const sortOptions = ['Tạo mới nhất', 'Hẹn giao sớm nhất', 'Ưu tiên cao nhất'];

const statusQueryMap: Record<string, string | undefined> = {
  'Tất cả trạng thái': undefined,
  'Chờ xác nhận': 'DRAFT',
  'Xác nhận': 'CONFIRMED',
  'Đóng đơn': 'PACKING',
  'ĐVVC đã lấy hàng': 'READY_TO_DELIVER',
  'Đang vận chuyển': 'DELIVERING',
  'Đã nhận hàng': 'COMPLETED',
  'Hoàn thành': 'COMPLETED',
  'Đã hủy': 'CANCELLED',
  'Đã hoàn': undefined,
};

function recordLabel(record?: RetailRecord): string {
  if (!record) {
    return '—';
  }

  return String(record.fullName ?? record.name ?? record.username ?? record.code ?? '—');
}

function formatMoney(value: unknown): string {
  const amount = Number(value ?? 0);

  return `${moneyFormat.format(Number.isFinite(amount) ? amount : 0)} đ`;
}

function formatDate(value: unknown): string {
  if (!value) {
    return '—';
  }

  const date = new Date(String(value));

  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

function getPriorityLabel(scheduledAt: unknown): 'Bình thường' | 'Cao' | 'Gấp' {
  if (!scheduledAt) {
    return 'Bình thường';
  }

  const deliveryTime = new Date(String(scheduledAt)).getTime();
  const hoursUntilDelivery = (deliveryTime - Date.now()) / 3_600_000;

  if (!Number.isFinite(hoursUntilDelivery)) {
    return 'Bình thường';
  }

  if (hoursUntilDelivery <= 24) {
    return 'Gấp';
  }

  return hoursUntilDelivery <= 72 ? 'Cao' : 'Bình thường';
}

export default function SalesOrdersPage() {
  const workspaceFilters = useWorkspaceLocationFilters();
  const columns = useTableColumns({
    code: 'Mã đơn',
    customer: 'Khách hàng',
    status: 'Trạng thái',
    type: 'Hình thức',
    priority: 'Ưu tiên',
    stock: 'Tồn kho',
    assignee: 'Phụ trách',
    shipper: 'Người giao hàng',
    appointment: 'Hẹn giao',
    products: 'Sản phẩm',
    address: 'Địa chỉ nhận hàng',
    total: 'Tổng tiền',
    deposit: 'Tiền cọc',
    due: 'Còn thu',
    createdAt: 'Ngày tạo',
  });
  const user = useAuthStore((state) => state.session?.user);
  const permissions = user?.permissions ?? [];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState(statusOptions[0]);
  const [priority, setPriority] = useState(priorityOptions[0]);
  const [fulfillment, setFulfillment] = useState(fulfillmentOptions[0]);
  const [stock, setStock] = useState(stockOptions[0]);
  const [payment, setPayment] = useState(paymentOptions[0]);
  const [sort, setSort] = useState(sortOptions[0]);
  const [mineOnly, setMineOnly] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const serverStatus = statusQueryMap[status];
  const orderType = Object.entries(orderTypeLabels).find(([, label]) => label === fulfillment)?.[0];
  const sortField = sort === 'Hẹn giao sớm nhất' ? 'scheduledAt' : 'createdAt';
  const sortDirection = sort === 'Hẹn giao sớm nhất' ? 'asc' : 'desc';

  const orders = useQuery({
    queryKey: [
      'orders',
      user?.businessId,
      workspaceFilters,
      page,
      pageSize,
      keyword,
      serverStatus,
      orderType,
      sortField,
      sortDirection,
      mineOnly,
    ],
    queryFn: () =>
      listResource('orders', {
        ...workspaceFilters,
        page,
        limit: pageSize,
        keyword: keyword.trim() || undefined,
        status: serverStatus,
        orderType,
        responsibleId: mineOnly ? user?.id : undefined,
        sort: sortField,
        direction: sortDirection,
      }),
    enabled: permissions.includes('orders.read'),
  });

  const customers = useQuery({
    queryKey: ['lookup', 'customers', user?.businessId],
    queryFn: () => listResource('customers', { limit: 100 }),
    enabled: permissions.includes('orders.read'),
  });

  const users = useQuery({
    queryKey: ['lookup', 'users', user?.businessId],
    queryFn: () => listResource('users', { limit: 100 }),
    enabled: permissions.includes('users.read'),
  });
  const warehouses = useQuery({
    queryKey: ['lookup', 'warehouses', user?.businessId],
    queryFn: () => listResource('warehouses', { limit: 100 }),
    enabled: permissions.includes('warehouses.read'),
  });

  const rawOrders = orders.data?.data ?? [];
  const orderDetails = useQueries({
    queries: rawOrders.map((order) => ({
      queryKey: ['order-detail', order.id],
      queryFn: () => getResource<OrderDetail>(`/orders/${encodeURIComponent(order.id)}`),
      enabled: permissions.includes('orders.read'),
    })),
  });
  const deliveries = useQueries({
    queries: rawOrders.map((order) => ({
      queryKey: ['order-delivery', order.id],
      queryFn: () =>
        getResource<Delivery | null>(`/orders/${encodeURIComponent(order.id)}/delivery`),
      enabled: order.channel !== 'POS' && permissions.includes('orders.read'),
    })),
  });
  const orderPayments = useQueries({
    queries: rawOrders.map((order) => ({
      queryKey: ['order-payments', order.id],
      queryFn: () =>
        listResource(`orders/${encodeURIComponent(order.id)}/payments`, { limit: 100 }),
      enabled: permissions.includes('orders.read'),
    })),
  });
  const orderInventory = useQueries({
    queries: rawOrders.map((order) => ({
      queryKey: ['order-list-inventory', order.warehouseId],
      queryFn: () =>
        listResource('inventory', {
          warehouseId: String(order.warehouseId),
          limit: 100,
        }),
      enabled: Boolean(order.warehouseId && permissions.includes('inventory.read')),
    })),
  });

  const rows = useMemo(
    () =>
      rawOrders
        .map((order, index) => {
          const detail = orderDetails[index]?.data;
          const delivery = deliveries[index]?.data;
          const payments = (orderPayments[index]?.data?.data ?? []) as Payment[];
          const paidAmount = payments
            .filter((item) => item.status === 'COMPLETED')
            .reduce((total, item) => total + Number(item.amount ?? 0), 0);
          const inventory = orderInventory[index]?.data?.data ?? [];
          const stockKnown = Boolean(orderInventory[index]?.data);
          const stockByProduct = new Map(inventory.map((item) => [String(item.productId), item]));
          const stockShortage =
            stockKnown &&
            (detail?.items?.some((item) => {
              if (!item.productId) {
                return false;
              }

              const stockRecord = stockByProduct.get(item.productId);
              const available =
                Number(stockRecord?.quantity ?? 0) - Number(stockRecord?.reservedQuantity ?? 0);

              return available < Number(item.quantity);
            }) ??
              false);

          return {
            order,
            detail,
            delivery,
            paidAmount,
            stockByProduct,
            stockKnown,
            stockShortage,
            priorityLabel: getPriorityLabel(
              order.channel === 'POS' ? undefined : order.scheduledAt,
            ),
          };
        })
        .filter(({ order, priorityLabel, stockShortage, stockByProduct, stockKnown, detail }) => {
          if (status === 'Đã hoàn' && order.paymentStatus !== 'REFUNDED') {
            return false;
          }

          if (priority !== priorityOptions[0] && priority !== priorityLabel) {
            return false;
          }

          if (stock !== stockOptions[0] && !stockKnown) {
            return false;
          }

          if (stock === 'Đủ hàng' && stockShortage) {
            return false;
          }

          if (
            stock === 'Thiếu một phần' &&
            (!stockShortage ||
              !detail?.items?.some(
                (item) => Number(stockByProduct.get(String(item.productId))?.quantity ?? 0) > 0,
              ))
          ) {
            return false;
          }

          if (
            stock === 'Hết hàng' &&
            (!stockShortage ||
              detail?.items?.some(
                (item) => Number(stockByProduct.get(String(item.productId))?.quantity ?? 0) > 0,
              ))
          ) {
            return false;
          }

          if (payment === 'Chờ nộp tiền' && order.paymentStatus === 'PAID') {
            return false;
          }

          return payment !== 'Đã nộp tiền' || order.paymentStatus === 'PAID';
        })
        .sort((first, second) => {
          if (sort !== 'Ưu tiên cao nhất') {
            return 0;
          }

          const priorityRank = { 'Bình thường': 0, Cao: 1, Gấp: 2 };

          return priorityRank[second.priorityLabel] - priorityRank[first.priorityLabel];
        }),
    [
      rawOrders,
      orderDetails,
      deliveries,
      orderPayments,
      orderInventory,
      status,
      priority,
      stock,
      payment,
      sort,
    ],
  );

  const customerMap = new Map(customers.data?.data.map((item) => [item.id, item]) ?? []);
  const userMap = new Map(users.data?.data.map((item) => [item.id, item]) ?? []);
  const warehouseMap = new Map(warehouses.data?.data.map((item) => [item.id, item]) ?? []);
  const total = orders.data?.meta.total ?? 0;
  const totalPages = orders.data?.meta.totalPages ?? 1;
  const now = Date.now();
  const deliveryCutoff = now + 2 * 24 * 60 * 60 * 1000;
  const attentionOrders = rows.flatMap(({ order, stockShortage }) => {
    if (['COMPLETED', 'CANCELLED'].includes(String(order.status))) {
      return [];
    }

    const missingStock = stockShortage && !order.stockPostedAt;
    const scheduledTime =
      order.channel !== 'POS' && order.scheduledAt ? Date.parse(String(order.scheduledAt)) : NaN;
    const deliveryWarning =
      scheduledTime <= deliveryCutoff
        ? scheduledTime < now
          ? 'Quá hạn giao'
          : 'Sắp đến hạn giao'
        : null;

    return missingStock || deliveryWarning ? [{ order, missingStock, deliveryWarning }] : [];
  });
  const resetPage = () => setPage(1);
  const resetFilters = () => {
    setKeyword('');
    setStatus(statusOptions[0]);
    setPriority(priorityOptions[0]);
    setFulfillment(fulfillmentOptions[0]);
    setStock(stockOptions[0]);
    setPayment(paymentOptions[0]);
    setSort(sortOptions[0]);
    setMineOnly(false);
    setPage(1);
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đơn hàng">
      <div className="catalog-list ikiot-inner-page staffs-page orders-list-page">
        <CatalogListHeading
          section="Đơn hàng"
          title="Danh sách đơn"
          description="Theo dõi đơn theo trạng thái, mức ưu tiên và tình trạng hàng trên kệ"
          actions={
            permissions.includes('orders.write') ? (
              <Link className="btn btn-primary" href={appRoutes.createOrder}>
                <Plus className="size-4" aria-hidden="true" /> Tạo đơn
              </Link>
            ) : null
          }
        />

        <section className="orders-list-content" aria-label="Danh sách đơn hàng">
          {attentionOrders.length ? (
            <section aria-labelledby="orders-attention-heading" className="orders-list-attention">
              <p
                className="orders-list-attention-heading"
                id="orders-attention-heading"
                role="status"
              >
                <AlertTriangle aria-hidden="true" />
                <strong>{attentionOrders.length} đơn cần chú ý trên trang này</strong>
              </p>
              <ul className="orders-list-attention-items">
                {attentionOrders.map(({ order, missingStock, deliveryWarning }) => (
                  <li key={order.id}>
                    <Link href={appRoutes.orderDetail(order.id)} prefetch={false}>
                      <strong>{String(order.code || `#${order.id.slice(0, 8)}`)}</strong>
                      <span>
                        {missingStock ? 'Thiếu hàng' : null}
                        {missingStock && deliveryWarning ? ' · ' : null}
                        {deliveryWarning
                          ? `${deliveryWarning} · ${formatDate(order.scheduledAt)}`
                          : null}
                      </span>
                      <ChevronRight aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <TableToolbar
            columns={columns}
            filtersClassName="orders-list-filters catalog-list-filters"
          >
            <label className="orders-list-search catalog-list-search">
              <Search aria-hidden="true" />
              <span className="sr-only">Tìm đơn hàng</span>
              <input
                onChange={(event) => {
                  setKeyword(event.target.value);
                  resetPage();
                }}
                placeholder="Mã đơn, tên, SĐT khách..."
                type="search"
                value={keyword}
              />
            </label>

            <SearchFilter
              ariaLabel="Lọc theo trạng thái đơn hàng"
              onChange={(value) => {
                setStatus(value);
                resetPage();
              }}
              options={statusOptions}
              triggerClassName="orders-list-select"
              value={status}
            />

            <SearchFilter
              ariaLabel="Lọc theo độ ưu tiên"
              onChange={(value) => {
                setPriority(value);
                resetPage();
              }}
              options={priorityOptions}
              triggerClassName="orders-list-select"
              value={priority}
            />

            <SearchFilter
              ariaLabel="Lọc theo hình thức đơn hàng"
              onChange={(value) => {
                setFulfillment(value);
                resetPage();
              }}
              options={fulfillmentOptions}
              triggerClassName="orders-list-select"
              value={fulfillment}
            />

            <SearchFilter
              ariaLabel="Lọc theo tồn kho"
              onChange={(value) => {
                setStock(value);
                resetPage();
              }}
              options={stockOptions}
              triggerClassName="orders-list-select"
              value={stock}
            />

            <SearchFilter
              ariaLabel="Lọc theo thanh toán"
              onChange={(value) => {
                setPayment(value);
                resetPage();
              }}
              options={paymentOptions}
              triggerClassName="orders-list-select"
              value={payment}
            />

            <SearchFilter
              ariaLabel="Sắp xếp đơn hàng"
              onChange={(value) => {
                setSort(value);
                resetPage();
              }}
              options={sortOptions}
              triggerClassName="orders-list-select"
              value={sort}
            />

            <label className="orders-list-mine">
              <input
                checked={mineOnly}
                onChange={(event) => {
                  setMineOnly(event.target.checked);
                  resetPage();
                }}
                type="checkbox"
              />
              <span>Đơn tôi phụ trách</span>
            </label>

            <button className="orders-list-reset" onClick={resetFilters} type="button">
              <RotateCcw aria-hidden="true" />
              Xóa lọc
            </button>
          </TableToolbar>

          {orders.isError ? (
            <p className="orders-list-error" role="alert">
              {orders.error.message}
            </p>
          ) : null}

          <SalesTable
            tableClassName="orders-main-table"
            state={
              <>
                {orders.isPending ? (
                  <div className="orders-list-state" role="status">
                    <span className="orders-list-spinner" />
                    <strong>Đang tải đơn hàng...</strong>
                  </div>
                ) : null}

                {!orders.isPending && rows.length === 0 ? (
                  <div className="orders-list-state">
                    <ShoppingCart aria-hidden="true" />
                    <strong>Không có đơn hàng</strong>
                    <span>Chưa có đơn nào phù hợp với bộ lọc hiện tại</span>
                  </div>
                ) : null}
              </>
            }
          >
            <thead>
              <tr>
                <th {...columns.cell('code')}>{columns.label('code')}</th>
                <th {...columns.cell('customer')}>{columns.label('customer')}</th>
                <th {...columns.cell('status')}>{columns.label('status')}</th>
                <th {...columns.cell('type')}>{columns.label('type')}</th>
                <th {...columns.cell('priority')}>{columns.label('priority')}</th>
                <th {...columns.cell('stock')}>{columns.label('stock')}</th>
                <th {...columns.cell('assignee')}>{columns.label('assignee')}</th>
                <th {...columns.cell('shipper')}>{columns.label('shipper')}</th>
                <th {...columns.cell('appointment')}>{columns.label('appointment')}</th>
                <th {...columns.cell('products')}>{columns.label('products')}</th>
                <th {...columns.cell('address')}>{columns.label('address')}</th>
                <th {...columns.cell('total')}>{columns.label('total')}</th>
                <th {...columns.cell('deposit')}>{columns.label('deposit')}</th>
                <th {...columns.cell('due')}>{columns.label('due')}</th>
                <th {...columns.cell('createdAt')}>{columns.label('createdAt')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(
                ({
                  order,
                  detail,
                  delivery,
                  paidAmount,
                  priorityLabel,
                  stockByProduct,
                  stockKnown,
                  stockShortage,
                }) => {
                  const customer = customerMap.get(String(order.customerId ?? ''));
                  const type = getOrderType(order.channel, order.fulfillmentType);
                  const isPos = type === 'POS';
                  const customerName = String(
                    detail?.customerName ??
                      (isPos && !order.customerId ? 'Khách vãng lai' : recordLabel(customer)),
                  );
                  const customerPhone = String(detail?.customerPhone ?? customer?.phone ?? '');
                  const address = isPos
                    ? String(detail?.branchAddress || detail?.branchName || '—')
                    : String(delivery?.deliveryAddress ?? '—');
                  const creator =
                    String(order.createdBy ?? '') === user?.id
                      ? ({ id: user.id, fullName: user.fullName } as RetailRecord)
                      : userMap.get(String(order.createdBy ?? ''));
                  const assignee = userMap.get(String(delivery?.assignedTo ?? ''));
                  const totalAmount = Number(order.totalAmount ?? 0);
                  const warehouse = warehouseMap.get(String(order.warehouseId ?? ''));

                  return (
                    <Fragment key={order.id}>
                      <DetailTableRow
                        className="orders-list-data-row"
                        href={appRoutes.orderDetail(order.id)}
                      >
                        <td {...columns.cell('code')} className="orders-list-code">
                          <Link href={appRoutes.orderDetail(order.id)}>
                            {String(order.code ?? '—')}
                          </Link>
                          <small>{recordLabel(warehouse)}</small>
                        </td>
                        <td {...columns.cell('customer')}>
                          <strong>{customerName}</strong>
                          <small>{customerPhone}</small>
                        </td>
                        <td {...columns.cell('status')}>
                          <span
                            className={`orders-list-status status-${String(order.status).toLowerCase()}`}
                          >
                            {statusLabels[String(order.status)] ?? String(order.status ?? '—')}
                          </span>
                        </td>
                        <td {...columns.cell('type')}>{orderTypeLabels[type]}</td>
                        <td {...columns.cell('priority')}>
                          <span
                            className={`orders-list-pill ${priorityLabel === 'Cao' || priorityLabel === 'Gấp' ? 'is-priority' : ''}`}
                          >
                            {priorityLabel}
                          </span>
                        </td>
                        <td {...columns.cell('stock')}>
                          <span className={`orders-list-pill ${stockShortage ? 'is-danger' : ''}`}>
                            {order.stockPostedAt
                              ? 'Đã xuất kho'
                              : !stockKnown
                                ? 'Chưa rõ'
                                : stockShortage
                                  ? 'Hết hàng'
                                  : 'Đủ hàng'}
                          </span>
                        </td>
                        <td {...columns.cell('assignee')}>
                          {String(
                            detail?.responsibleName ??
                              (order.responsibleId
                                ? recordLabel(userMap.get(String(order.responsibleId)))
                                : recordLabel(creator)),
                          )}
                        </td>
                        <td {...columns.cell('shipper')}>
                          {type !== 'DELIVERY'
                            ? 'Không có'
                            : String(
                                detail?.shipperName ??
                                  (assignee ? recordLabel(assignee) : 'Chưa phân công'),
                              )}
                        </td>
                        <td {...columns.cell('appointment')}>
                          {isPos ? 'Không có' : formatDate(order.scheduledAt)}
                        </td>
                        <td {...columns.cell('products')}>
                          <button
                            aria-expanded={expandedOrderId === order.id}
                            className="orders-list-product-pill"
                            onClick={(event) => {
                              event.stopPropagation();
                              setExpandedOrderId(expandedOrderId === order.id ? null : order.id);
                            }}
                            type="button"
                          >
                            {detail?.items?.length ?? 0} sản phẩm
                          </button>
                        </td>
                        <td {...columns.cell('address')}>{address}</td>
                        <td {...columns.cell('total')}>{formatMoney(totalAmount)}</td>
                        <td {...columns.cell('deposit')}>{formatMoney(paidAmount)}</td>
                        <td {...columns.cell('due')}>
                          {formatMoney(Math.max(totalAmount - paidAmount, 0))}
                        </td>
                        <td {...columns.cell('createdAt')}>
                          {formatDate(order.createdAt)}
                          <ChevronRight
                            aria-hidden="true"
                            className={
                              expandedOrderId === order.id
                                ? 'invoice-chevron expanded'
                                : 'invoice-chevron'
                            }
                          />
                        </td>
                      </DetailTableRow>
                      {expandedOrderId === order.id ? (
                        <tr className="orders-list-expanded-row">
                          <td colSpan={columns.span()}>
                            <div className="orders-list-expanded">
                              <section>
                                <div className="orders-list-expanded-heading">
                                  <h3>Sản phẩm ({detail?.items?.length ?? 0})</h3>
                                  <div className="orders-list-expanded-actions">
                                    <button
                                      disabled
                                      title="Chức năng yêu cầu sản xuất đang được phát triển"
                                      type="button"
                                    >
                                      Tạo YCSX
                                    </button>
                                    <Link href={appRoutes.orderDetail(order.id)}>
                                      Xem chi tiết <ChevronRight aria-hidden="true" />
                                    </Link>
                                  </div>
                                </div>
                                {detail?.items?.length ? (
                                  <div className="orders-list-expanded-items">
                                    <table>
                                      <thead>
                                        <tr>
                                          <th>Sản phẩm</th>
                                          <th>SL</th>
                                          <th>Thành tiền</th>
                                          <th>Tồn kho</th>
                                          <th>Nguồn hàng</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {detail.items.map((item) => {
                                          const stockRecord = stockByProduct.get(
                                            String(item.productId),
                                          );
                                          const available =
                                            Number(stockRecord?.quantity ?? 0) -
                                            Number(stockRecord?.reservedQuantity ?? 0);
                                          const shortage = Math.max(
                                            Number(item.quantity) - available,
                                            0,
                                          );

                                          return (
                                            <tr key={item.id}>
                                              <td>
                                                <strong>{item.itemName}</strong>
                                                <small>{item.itemCode}</small>
                                              </td>
                                              <td>{item.quantity}</td>
                                              <td>{formatMoney(item.lineTotal)}</td>
                                              <td>
                                                {order.stockPostedAt ? (
                                                  'Đã xuất kho'
                                                ) : stockKnown ? (
                                                  <>
                                                    <span
                                                      className={`orders-list-pill ${shortage > 0 ? 'is-danger' : ''}`}
                                                    >
                                                      {shortage > 0 ? 'Hết hàng' : 'Đủ hàng'}
                                                    </span>
                                                    <small>
                                                      Trên kệ {Math.max(available, 0)} · thiếu{' '}
                                                      {shortage}
                                                    </small>
                                                  </>
                                                ) : (
                                                  'Chưa rõ'
                                                )}
                                              </td>
                                              <td>{recordLabel(warehouse)}</td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : (
                                  <p>Đang tải sản phẩm trong đơn…</p>
                                )}
                              </section>
                              <section className="orders-list-expanded-delivery">
                                <h3>
                                  {isPos ? 'Bán tại quầy và thanh toán' : 'Giao hàng và thanh toán'}
                                </h3>
                                <dl>
                                  <div>
                                    <dt>Nơi bán</dt>
                                    <dd>{String(detail?.branchName ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>Nguồn hàng</dt>
                                    <dd>
                                      {String(detail?.warehouseName ?? recordLabel(warehouse))}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Người phụ trách</dt>
                                    <dd>{String(detail?.responsibleName ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>Người bán</dt>
                                    <dd>{String(detail?.sellerName ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>Hình thức</dt>
                                    <dd>{orderTypeLabels[type]}</dd>
                                  </div>
                                  <div>
                                    <dt>{isPos ? 'Khách hàng' : 'Người nhận'}</dt>
                                    <dd>
                                      {isPos
                                        ? customerName
                                        : String(delivery?.recipientName ?? customerName)}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>{isPos ? 'SĐT khách hàng' : 'SĐT nhận'}</dt>
                                    <dd>
                                      {String(delivery?.recipientPhone ?? (customerPhone || '—'))}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>{isPos ? 'Địa chỉ chi nhánh bán' : 'Địa chỉ nhận hàng'}</dt>
                                    <dd>{address}</dd>
                                  </div>
                                  <div>
                                    <dt>Tổng tiền</dt>
                                    <dd>{formatMoney(totalAmount)}</dd>
                                  </div>
                                  <div>
                                    <dt>Tiền cọc</dt>
                                    <dd>{formatMoney(paidAmount)}</dd>
                                  </div>
                                  <div>
                                    <dt>Còn phải thu</dt>
                                    <dd>
                                      <strong>
                                        {formatMoney(Math.max(totalAmount - paidAmount, 0))}
                                      </strong>
                                    </dd>
                                  </div>
                                </dl>
                              </section>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                },
              )}
            </tbody>
          </SalesTable>
        </section>

        <PaginationFooter
          ariaLabel="Phân trang đơn hàng"
          className="orders-list-pagination"
          isLoading={orders.isPending}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={total}
          totalLabel="đơn"
          totalPages={totalPages}
        />
      </div>
    </ProtectedAuthShell>
  );
}
