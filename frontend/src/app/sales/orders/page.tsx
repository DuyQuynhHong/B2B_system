'use client';

import { useQueries, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronRight,
  ListFilter,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
} from 'lucide-react';
import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { SearchFilter } from '@/components/ui/search-filter';
import { SalesTable } from '@/components/ui/sales-table';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { getResource, listResource, type RetailRecord } from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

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
const fulfillmentOptions = ['Mọi hình thức giao', 'Khách tới lấy', 'Giao tận nơi'];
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
  const sortField = sort === 'Hẹn giao sớm nhất' ? 'scheduledAt' : 'createdAt';
  const sortDirection = sort === 'Hẹn giao sớm nhất' ? 'asc' : 'desc';

  const orders = useQuery({
    queryKey: [
      'orders',
      user?.businessId,
      page,
      pageSize,
      keyword,
      serverStatus,
      sortField,
      sortDirection,
      mineOnly,
    ],
    queryFn: () =>
      listResource('orders', {
        page,
        limit: pageSize,
        keyword: keyword.trim() || undefined,
        status: serverStatus,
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
      enabled: permissions.includes('orders.read'),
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
            priorityLabel: getPriorityLabel(order.scheduledAt),
          };
        })
        .filter(({ order, priorityLabel, stockShortage, stockByProduct, stockKnown, detail }) => {
          if (status === 'Đã hoàn' && order.paymentStatus !== 'REFUNDED') {
            return false;
          }

          if (priority !== priorityOptions[0] && priority !== priorityLabel) {
            return false;
          }

          if (fulfillment === 'Khách tới lấy' && order.fulfillmentType !== 'PICKUP') {
            return false;
          }

          if (fulfillment === 'Giao tận nơi' && order.fulfillmentType !== 'DELIVERY') {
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
      fulfillment,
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
  const shortageCount = rows.filter((row) => row.stockKnown && row.stockShortage).length;
  const dueSoonCount = rows.filter((row) => {
    if (!row.order.scheduledAt || ['COMPLETED', 'CANCELLED'].includes(String(row.order.status))) {
      return false;
    }

    return (
      new Date(String(row.order.scheduledAt)).getTime() - Date.now() <= 2 * 24 * 60 * 60 * 1000
    );
  }).length;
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
          {shortageCount || dueSoonCount ? (
            <div className="orders-list-attention" role="status">
              <AlertTriangle aria-hidden="true" />
              <strong>Có đơn cần chú ý:</strong>
              {shortageCount ? <span>{shortageCount} đơn thiếu hàng</span> : null}
              {dueSoonCount ? (
                <span>{dueSoonCount} đơn sắp tới ngày giao (trong 2 ngày, kể cả quá hạn)</span>
              ) : null}
            </div>
          ) : null}
          <div className="orders-list-filters catalog-list-filters">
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
              ariaLabel="Lọc theo giao hàng"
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

            <button aria-label="Bộ lọc" className="orders-list-filter-button" type="button">
              <ListFilter aria-hidden="true" />
            </button>
          </div>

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
                <th>Mã đơn</th>
                <th>Khách hàng</th>
                <th>Trạng thái</th>
                <th>Hình thức giao</th>
                <th>Ưu tiên</th>
                <th>Tồn kho</th>
                <th>Phụ trách</th>
                <th>Người giao hàng</th>
                <th>Hẹn giao</th>
                <th>Sản phẩm</th>
                <th>Địa chỉ nhận hàng</th>
                <th>Tổng tiền</th>
                <th>Tiền cọc</th>
                <th>Còn thu</th>
                <th>Ngày tạo</th>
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
                  const creator =
                    String(order.createdBy ?? '') === user?.id
                      ? ({ id: user.id, fullName: user.fullName } as RetailRecord)
                      : userMap.get(String(order.createdBy ?? ''));
                  const assignee = userMap.get(String(delivery?.assignedTo ?? ''));
                  const totalAmount = Number(order.totalAmount ?? 0);
                  const warehouse = warehouseMap.get(String(order.warehouseId ?? ''));

                  return (
                    <Fragment key={order.id}>
                      <tr
                        aria-expanded={expandedOrderId === order.id}
                        className="orders-list-data-row"
                        onClick={() =>
                          setExpandedOrderId(expandedOrderId === order.id ? null : order.id)
                        }
                      >
                        <td className="orders-list-code">
                          <Link
                            href={appRoutes.orderDetail(order.id)}
                            onClick={(event) => event.stopPropagation()}
                          >
                            {String(order.code ?? '—')}
                          </Link>
                          <small>{recordLabel(warehouse)}</small>
                        </td>
                        <td>
                          <strong>{recordLabel(customer)}</strong>
                          <small>{String(customer?.phone ?? '')}</small>
                        </td>
                        <td>
                          <span
                            className={`orders-list-status status-${String(order.status).toLowerCase()}`}
                          >
                            {statusLabels[String(order.status)] ?? String(order.status ?? '—')}
                          </span>
                        </td>
                        <td>
                          {order.fulfillmentType === 'DELIVERY'
                            ? 'Giao tận nơi'
                            : 'Nhận tại cửa hàng'}
                        </td>
                        <td>
                          <span
                            className={`orders-list-pill ${priorityLabel === 'Cao' || priorityLabel === 'Gấp' ? 'is-priority' : ''}`}
                          >
                            {priorityLabel}
                          </span>
                        </td>
                        <td>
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
                        <td>
                          {String(
                            detail?.responsibleName ??
                              (order.responsibleId
                                ? recordLabel(userMap.get(String(order.responsibleId)))
                                : recordLabel(creator)),
                          )}
                        </td>
                        <td>{String(detail?.shipperName ?? recordLabel(assignee))}</td>
                        <td>{formatDate(order.scheduledAt)}</td>
                        <td>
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
                        <td>{String(delivery?.deliveryAddress ?? '—')}</td>
                        <td>{formatMoney(totalAmount)}</td>
                        <td>{formatMoney(paidAmount)}</td>
                        <td>{formatMoney(Math.max(totalAmount - paidAmount, 0))}</td>
                        <td>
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
                      </tr>
                      {expandedOrderId === order.id ? (
                        <tr className="orders-list-expanded-row">
                          <td colSpan={15}>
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
                                <h3>Giao hàng &amp; thanh toán</h3>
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
                                    <dd>
                                      {order.fulfillmentType === 'DELIVERY'
                                        ? 'Giao tận nơi'
                                        : 'Khách tới lấy'}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Người nhận</dt>
                                    <dd>
                                      {String(delivery?.recipientName ?? recordLabel(customer))}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>SĐT nhận</dt>
                                    <dd>
                                      {String(delivery?.recipientPhone ?? customer?.phone ?? '—')}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Địa chỉ</dt>
                                    <dd>{String(delivery?.deliveryAddress ?? '—')}</dd>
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
