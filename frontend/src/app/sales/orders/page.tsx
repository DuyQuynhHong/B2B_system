'use client';

import { useQueries, useQuery } from '@tanstack/react-query';
import { ChevronRight, ListFilter, Plus, RotateCcw, Search, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { getResource, listResource, type RetailRecord } from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

type OrderDetail = RetailRecord & {
  items?: Array<{ id: string; itemName: string; quantity: string }>;
};

type Delivery = RetailRecord & {
  assignedTo?: string | null;
  deliveryAddress?: string;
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

type OpenFilter = 'status' | 'priority' | 'fulfillment' | 'stock' | 'payment' | 'sort' | null;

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
  const [openFilter, setOpenFilter] = useState<OpenFilter>(null);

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
        createdBy: mineOnly ? user?.id : undefined,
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

          return {
            order,
            detail,
            delivery,
            paidAmount,
            priorityLabel: getPriorityLabel(order.scheduledAt),
          };
        })
        .filter(({ order, priorityLabel }) => {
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

          if (stock === 'Đủ hàng' && !order.stockPostedAt) {
            return false;
          }

          if (stock === 'Thiếu một phần' || stock === 'Hết hàng') {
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
  const total = orders.data?.meta.total ?? 0;
  const totalPages = orders.data?.meta.totalPages ?? 1;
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
    setOpenFilter(null);
    setPage(1);
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đơn hàng">
      <div className="orders-list-page">
        <header className="orders-list-heading">
          <nav aria-label="Đường dẫn" className="orders-list-breadcrumb">
            <Link href={appRoutes.dashboard}>Trang chủ</Link>
            <ChevronRight aria-hidden="true" />
            <span>Đơn hàng</span>
            <ChevronRight aria-hidden="true" />
            <strong>Danh sách đơn</strong>
          </nav>

          <div className="orders-list-title-row">
            <div>
              <h1>Đơn hàng</h1>
              <p>Theo dõi đơn theo trạng thái, mức ưu tiên và tình trạng hàng trên kệ</p>
            </div>

            {permissions.includes('orders.write') ? (
              <Link className="orders-list-create" href={appRoutes.createOrder}>
                <Plus aria-hidden="true" />
                Tạo đơn
              </Link>
            ) : null}
          </div>
        </header>

        <section className="orders-list-content" aria-label="Danh sách đơn hàng">
          <div className="orders-list-filters">
            <label className="orders-list-search">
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

            <DropdownFilter
              onChange={(value) => {
                setStatus(value);
                setOpenFilter(null);
                resetPage();
              }}
              onToggle={() => setOpenFilter(openFilter === 'status' ? null : 'status')}
              open={openFilter === 'status'}
              options={statusOptions}
              triggerClassName="orders-list-select"
              value={status}
            />

            <DropdownFilter
              onChange={(value) => {
                setPriority(value);
                setOpenFilter(null);
                resetPage();
              }}
              onToggle={() => setOpenFilter(openFilter === 'priority' ? null : 'priority')}
              open={openFilter === 'priority'}
              options={priorityOptions}
              triggerClassName="orders-list-select"
              value={priority}
            />

            <DropdownFilter
              onChange={(value) => {
                setFulfillment(value);
                setOpenFilter(null);
                resetPage();
              }}
              onToggle={() => setOpenFilter(openFilter === 'fulfillment' ? null : 'fulfillment')}
              open={openFilter === 'fulfillment'}
              options={fulfillmentOptions}
              triggerClassName="orders-list-select"
              value={fulfillment}
            />

            <DropdownFilter
              onChange={(value) => {
                setStock(value);
                setOpenFilter(null);
                resetPage();
              }}
              onToggle={() => setOpenFilter(openFilter === 'stock' ? null : 'stock')}
              open={openFilter === 'stock'}
              options={stockOptions}
              triggerClassName="orders-list-select"
              value={stock}
            />

            <DropdownFilter
              onChange={(value) => {
                setPayment(value);
                setOpenFilter(null);
                resetPage();
              }}
              onToggle={() => setOpenFilter(openFilter === 'payment' ? null : 'payment')}
              open={openFilter === 'payment'}
              options={paymentOptions}
              triggerClassName="orders-list-select"
              value={payment}
            />

            <DropdownFilter
              onChange={(value) => {
                setSort(value);
                setOpenFilter(null);
                resetPage();
              }}
              onToggle={() => setOpenFilter(openFilter === 'sort' ? null : 'sort')}
              open={openFilter === 'sort'}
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

          <div className="orders-list-table-wrap">
            <table className="orders-list-table">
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
                {rows.map(({ order, detail, delivery, paidAmount, priorityLabel }) => {
                  const customer = customerMap.get(String(order.customerId ?? ''));
                  const creator =
                    String(order.createdBy ?? '') === user?.id
                      ? ({ id: user.id, fullName: user.fullName } as RetailRecord)
                      : userMap.get(String(order.createdBy ?? ''));
                  const assignee = userMap.get(String(delivery?.assignedTo ?? ''));
                  const totalAmount = Number(order.totalAmount ?? 0);
                  const productText = detail?.items?.length
                    ? `${detail.items[0].itemName}${
                        detail.items.length > 1 ? ` +${detail.items.length - 1}` : ''
                      }`
                    : '—';

                  return (
                    <tr key={order.id}>
                      <td className="orders-list-code">{String(order.code ?? '—')}</td>
                      <td>{recordLabel(customer)}</td>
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
                      <td>{priorityLabel}</td>
                      <td>{order.stockPostedAt ? 'Đã xuất kho' : 'Chưa xuất kho'}</td>
                      <td>{recordLabel(creator)}</td>
                      <td>{recordLabel(assignee)}</td>
                      <td>{formatDate(order.scheduledAt)}</td>
                      <td title={detail?.items?.map((item) => item.itemName).join(', ')}>
                        {productText}
                      </td>
                      <td>{String(delivery?.deliveryAddress ?? '—')}</td>
                      <td>{formatMoney(totalAmount)}</td>
                      <td>{formatMoney(paidAmount)}</td>
                      <td>{formatMoney(Math.max(totalAmount - paidAmount, 0))}</td>
                      <td>{formatDate(order.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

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
          </div>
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
