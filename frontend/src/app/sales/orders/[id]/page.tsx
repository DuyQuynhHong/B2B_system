'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, PackageCheck, Pencil, ShieldAlert, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';
import { getOrderType, orderTypeLabels } from '@/features/sales/order-type';
import {
  canAssignDeliveryStatus,
  deliveryShippersQuery,
} from '@/features/workspace/delivery-shippers';
import {
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

type OrderLine = RetailRecord & {
  itemCode?: string;
  itemName?: string;
  quantity?: string;
  unitPrice?: string;
  taxRate?: string;
  taxAmount?: string;
  lineTotal?: string;
  warehouseName?: string;
};

type OrderDetail = RetailRecord & {
  code?: string;
  channel?: string;
  status?: string;
  fulfillmentType?: string;
  paymentStatus?: string;
  totalAmount?: string;
  subtotal?: string;
  discountAmount?: string;
  promotionDiscountAmount?: string;
  taxAmount?: string;
  roundingAdjustment?: string;
  shippingFee?: string;
  note?: string;
  customerId?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  branchId?: string;
  branchAddress?: string | null;
  createdBy?: string;
  scheduledAt?: string;
  stockPostedAt?: string;
  items?: OrderLine[];
  history?: { id: string; label: string; at: string; actorName: string | null }[];
};

type Delivery = RetailRecord & {
  recipientName?: string;
  recipientPhone?: string;
  deliveryAddress?: string;
  assignedTo?: string;
  status?: string;
};

type Payment = RetailRecord & { amount?: string; status?: string };

const statusLabels: Record<string, string> = {
  DRAFT: 'Chờ xác nhận',
  CONFIRMED: 'Xác nhận',
  PACKING: 'Đóng đơn',
  READY_TO_DELIVER: 'Chờ vận chuyển',
  DELIVERING: 'Đang vận chuyển',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

const timeline = [
  ['CONFIRMED', 'Xác nhận'],
  ['PACKING', 'Đóng đơn'],
  ['READY_TO_DELIVER', 'Chờ vận chuyển'],
  ['DELIVERING', 'Đang vận chuyển'],
  ['RECEIVED', 'Đã nhận hàng'],
  ['COMPLETED', 'Hoàn thành'],
];

const moneyFormat = new Intl.NumberFormat('vi-VN');
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function money(value: unknown): string {
  const amount = Number(value ?? 0);

  return `${moneyFormat.format(Number.isFinite(amount) ? amount : 0)} đ`;
}

function date(value: unknown): string {
  if (!value) {
    return '—';
  }

  const parsed = new Date(String(value));

  return Number.isNaN(parsed.getTime()) ? '—' : dateFormat.format(parsed);
}

function label(record?: RetailRecord | null): string {
  return String(record?.fullName ?? record?.name ?? record?.username ?? record?.code ?? '—');
}

export default function SalesOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = decodeURIComponent(id);
  const client = useQueryClient();
  const { branchId, warehouseId } = useWorkspaceLocationFilters();
  const scope = new URLSearchParams({ history: 'true' });

  if (branchId) {
    scope.set('branchId', branchId);
  }

  if (warehouseId) {
    scope.set('warehouseId', warehouseId);
  }

  const currentUser = useAuthStore((state) => state.session?.user);
  const permissions = currentUser?.permissions ?? [];
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [packingOpen, setPackingOpen] = useState(false);
  const [packingNote, setPackingNote] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignedUserId, setAssignedUserId] = useState('');
  const [paymentKey, setPaymentKey] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');

  const orderQuery = useQuery({
    queryKey: ['order-detail', orderId, branchId, warehouseId],
    queryFn: () =>
      getResource<OrderDetail>(
        `/orders/${encodeURIComponent(orderId)}${scope.size ? `?${scope}` : ''}`,
      ),
    enabled: permissions.includes('orders.read'),
    refetchOnMount: 'always',
  });
  const deliveryQuery = useQuery({
    queryKey: ['order-delivery', orderId],
    queryFn: () => getResource<Delivery | null>(`/orders/${encodeURIComponent(orderId)}/delivery`),
    enabled: Boolean(
      orderQuery.data && orderQuery.data.channel !== 'POS' && permissions.includes('orders.read'),
    ),
  });
  const paymentsQuery = useQuery({
    queryKey: ['order-payments', orderId],
    queryFn: () => listResource(`orders/${encodeURIComponent(orderId)}/payments`, { limit: 100 }),
    enabled: orderQuery.isSuccess && permissions.includes('orders.read'),
  });
  const customersQuery = useQuery({
    queryKey: ['lookup', 'customers', currentUser?.businessId],
    queryFn: () => listResource('customers', { limit: 100 }),
    enabled: permissions.includes('customers.read'),
  });
  const branchesQuery = useQuery({
    queryKey: ['lookup', 'branches', currentUser?.businessId],
    queryFn: () => listResource('branches', { limit: 100 }),
    enabled: permissions.includes('branches.read'),
  });
  const usersQuery = useQuery({
    queryKey: ['lookup', 'users', currentUser?.businessId],
    queryFn: () => listResource('users', { limit: 100 }),
    enabled: permissions.includes('users.read'),
  });
  const delivery = deliveryQuery.data;
  const canAssign = Boolean(
    delivery?.id &&
    canAssignDeliveryStatus(delivery.status) &&
    permissions.includes('deliveries.assign'),
  );
  const shippers = useQuery({
    ...deliveryShippersQuery(delivery?.id ?? '', currentUser?.id),
    enabled: canAssign && assignOpen,
  });
  const eligibleShippers = shippers.data ?? [];
  const selectedShipper = eligibleShippers.find((shipper) => shipper.id === assignedUserId);

  const transition = useMutation({
    meta: { successMessage: 'Đã cập nhật đơn hàng.' },
    mutationFn: async ({ action, body }: { action: string; body?: unknown }) => {
      if (action === 'start-packing' && orderQuery.data?.status === 'DRAFT') {
        await postResourceAction(`/orders/${encodeURIComponent(orderId)}/confirm`);
      }

      return postResourceAction(`/orders/${encodeURIComponent(orderId)}/${action}`, body);
    },
    onSuccess: async (_result, variables) => {
      if (variables.action === 'start-packing') {
        setPackingOpen(false);
        setPackingNote('');
      }

      await client.invalidateQueries({ queryKey: ['order-detail', orderId] });
      await client.invalidateQueries({ queryKey: ['order-delivery', orderId] });
      await client.invalidateQueries({ queryKey: ['orders'] });
    },
  });
  const cancel = useMutation({
    meta: { successMessage: 'Đã hủy đơn hàng.' },
    mutationFn: () =>
      postResourceAction(`/orders/${encodeURIComponent(orderId)}/cancel`, {
        reason: cancelReason.trim() || undefined,
        restock: true,
      }),
    onSuccess: async () => {
      setCancelOpen(false);
      await client.invalidateQueries({ queryKey: ['order-detail', orderId] });
      await client.invalidateQueries({ queryKey: ['orders'] });
    },
  });
  const assignDelivery = useMutation({
    meta: { successMessage: 'Đã phân công giao hàng.' },
    mutationFn: () =>
      postResourceAction(
        `/deliveries/${encodeURIComponent(String(deliveryQuery.data?.id ?? ''))}/assign`,
        {
          assignedTo: assignedUserId,
        },
      ),
    onSuccess: async () => {
      setAssignOpen(false);
      await client.invalidateQueries({ queryKey: ['order-detail', orderId] });
      await client.invalidateQueries({ queryKey: ['order-delivery', orderId] });
      await client.invalidateQueries({ queryKey: ['delivery-tracking'] });
      await client.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  const order = orderQuery.data;
  const type = getOrderType(order?.channel, order?.fulfillmentType);
  const isPos = type === 'POS';
  const customer = customersQuery.data?.data.find((record) => record.id === order?.customerId);
  const branch = branchesQuery.data?.data.find((record) => record.id === order?.branchId);
  const customerName =
    order?.customerName ?? (isPos && !order?.customerId ? 'Khách vãng lai' : label(customer));
  const branchName = String(order?.branchName ?? label(branch));
  const branchAddress = String(order?.branchAddress || branch?.address || branchName);
  const creator = usersQuery.data?.data.find((record) => record.id === order?.createdBy);
  const payments = (paymentsQuery.data?.data ?? []) as Payment[];
  const paid = payments
    .filter((payment) => payment.status === 'COMPLETED')
    .reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0);
  const status = String(order?.status ?? 'DRAFT');
  const completedSteps: Record<string, number> = {
    DRAFT: 0,
    CONFIRMED: 1,
    PACKING: 2,
    READY_TO_DELIVER: 3,
    DELIVERING: 4,
    COMPLETED: timeline.length,
  };
  const completedStepCount = completedSteps[status] ?? 0;
  const priority =
    !isPos && order?.scheduledAt
      ? (new Date(String(order.scheduledAt)).getTime() - Date.now()) / 3_600_000 <= 24
        ? 'Gấp'
        : (new Date(String(order.scheduledAt)).getTime() - Date.now()) / 3_600_000 <= 72
          ? 'Cao'
          : 'Bình thường'
      : 'Bình thường';
  const total = Number(order?.totalAmount ?? 0);
  const remaining = Math.max(0, total - paid);
  const recordPayment = useMutation({
    meta: { successMessage: 'Đã ghi nhận thanh toán.' },
    mutationFn: () =>
      postResourceAction(`/orders/${encodeURIComponent(orderId)}/payments`, {
        method: paymentMethod,
        idempotencyKey: paymentKey,
      }),
    onSuccess: async () => {
      setPaymentKey('');
      await Promise.all([
        client.invalidateQueries({ queryKey: ['order-detail', orderId] }),
        client.invalidateQueries({ queryKey: ['order-payments', orderId] }),
        client.invalidateQueries({ queryKey: ['orders'] }),
      ]);
    },
  });
  const canWrite = permissions.includes('orders.write');
  const nextAction: Record<string, string> = {
    DRAFT: 'start-packing',
    CONFIRMED: 'start-packing',
    PACKING: 'ready-to-deliver',
  };
  const canComplete =
    delivery?.status === 'DELIVERED' &&
    status === 'DELIVERING' &&
    paymentsQuery.isSuccess &&
    remaining === 0 &&
    permissions.includes('orders.complete');
  const progress =
    delivery?.status === 'DELIVERED' && status === 'DELIVERING' ? 5 : completedStepCount;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Chi tiết đơn hàng">
      <div className="order-detail-page">
        <Modal
          title="Ghi nhận thanh toán"
          open={Boolean(paymentKey)}
          onClose={() => {
            if (!recordPayment.isPending) {
              setPaymentKey('');
            }
          }}
        >
          <p>Còn phải thu {money(remaining)}</p>
          <label className="order-detail-cancel-field">
            <span>
              Phương thức đã nhận
              <RequiredMark />
            </span>
            <select
              value={paymentMethod}
              disabled={recordPayment.isPending}
              onChange={(event) => setPaymentMethod(event.target.value)}
            >
              <option value="CASH">Tiền mặt</option>
              <option value="BANK_TRANSFER">Chuyển khoản</option>
            </select>
          </label>
          {recordPayment.isError ? (
            <p className="order-detail-error" role="alert">
              {recordPayment.error.message}
            </p>
          ) : null}
          <div className="order-detail-modal-actions">
            <button
              type="button"
              disabled={recordPayment.isPending}
              onClick={() => setPaymentKey('')}
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={recordPayment.isPending || remaining <= 0}
              onClick={() => recordPayment.mutate()}
            >
              Ghi nhận
            </button>
          </div>
        </Modal>
        <Modal
          description="Đơn sẽ được chuyển sang trạng thái đã hủy."
          onClose={() => setCancelOpen(false)}
          open={cancelOpen}
          title="Hủy đơn hàng"
        >
          <label className="order-detail-cancel-field">
            <span>Lý do hủy</span>
            <textarea
              onChange={(event) => setCancelReason(event.target.value)}
              rows={3}
              value={cancelReason}
            />
          </label>
          {cancel.isError ? <p className="order-detail-error">{cancel.error.message}</p> : null}
          <div className="order-detail-modal-actions">
            <button onClick={() => setCancelOpen(false)} type="button">
              Quay lại
            </button>
            <button disabled={cancel.isPending} onClick={() => cancel.mutate()} type="button">
              {cancel.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
            </button>
          </div>
        </Modal>
        <Modal
          className="order-detail-packing-modal"
          description={`${customerName} · ${branchName}. Xác nhận sẽ khóa hàng trên kệ cho đơn này.`}
          onClose={() => setPackingOpen(false)}
          open={packingOpen}
          title={`Đóng gói đơn ${String(orderQuery.data?.code ?? '')}`}
        >
          <div className="order-detail-packing-items">
            {orderQuery.data?.items?.map((item) => (
              <div key={item.id}>
                <span>
                  {item.itemName} · {item.itemCode}
                </span>
                <strong>× {item.quantity}</strong>
              </div>
            ))}
          </div>
          <label className="order-detail-cancel-field">
            <span>Ghi chú khi đóng gói</span>
            <textarea
              onChange={(event) => setPackingNote(event.target.value)}
              placeholder="Ví dụ: thùng 2 móp góc, đã chèn thêm xốp"
              rows={3}
              value={packingNote}
            />
          </label>
          {transition.isError ? (
            <p className="order-detail-error">{transition.error.message}</p>
          ) : null}
          <div className="order-detail-modal-actions">
            <button onClick={() => setPackingOpen(false)} type="button">
              Hủy
            </button>
            <button
              disabled={transition.isPending}
              onClick={() =>
                transition.mutate({
                  action: 'start-packing',
                  body: { note: packingNote.trim() || undefined },
                })
              }
              type="button"
            >
              {transition.isPending ? 'Đang xác nhận…' : 'Xác nhận đã đóng gói'}
            </button>
          </div>
        </Modal>
        <Modal
          description="Chọn nhân viên phụ trách giao đơn hàng này."
          onClose={() => setAssignOpen(false)}
          open={assignOpen}
          title="Phân công đơn hàng"
        >
          <label className="order-detail-cancel-field">
            <span>
              Nhân viên giao hàng
              <RequiredMark />
            </span>
            <select
              disabled={!shippers.isSuccess || eligibleShippers.length === 0}
              onChange={(event) => setAssignedUserId(event.target.value)}
              value={selectedShipper?.id ?? ''}
            >
              <option value="">
                {shippers.isPending
                  ? 'Đang tải nhân viên giao hàng…'
                  : eligibleShippers.length
                    ? 'Chọn nhân viên giao hàng'
                    : 'Chi nhánh chưa có nhân viên giao hàng phù hợp'}
              </option>
              {eligibleShippers.map((staff) => (
                <option key={staff.id} value={staff.id}>
                  {staff.fullName}
                </option>
              ))}
            </select>
          </label>
          {shippers.isError ? (
            <p className="order-detail-error" role="alert">
              {shippers.error.message}{' '}
              <button type="button" onClick={() => void shippers.refetch()}>
                Thử lại
              </button>
            </p>
          ) : null}
          {assignDelivery.isError ? (
            <p className="order-detail-error">{assignDelivery.error.message}</p>
          ) : null}
          <div className="order-detail-modal-actions">
            <button onClick={() => setAssignOpen(false)} type="button">
              Hủy
            </button>
            <button
              disabled={
                !canAssign ||
                !shippers.isSuccess ||
                !selectedShipper ||
                (delivery?.status === 'ASSIGNED' && selectedShipper.id === delivery.assignedTo) ||
                assignDelivery.isPending
              }
              onClick={() => assignDelivery.mutate()}
              type="button"
            >
              {assignDelivery.isPending ? 'Đang lưu…' : 'Lưu phân công'}
            </button>
          </div>
        </Modal>

        {orderQuery.isPending ? (
          <p className="order-detail-state">Đang tải thông tin đơn hàng…</p>
        ) : null}
        {orderQuery.isError ? (
          <p className="order-detail-error" role="alert">
            {orderQuery.error.message}
          </p>
        ) : null}
        {order ? (
          <>
            <header className="order-detail-heading">
              <nav aria-label="Đường dẫn" className="orders-list-breadcrumb">
                <Link href={appRoutes.dashboard}>Trang chủ</Link>
                <ChevronRight aria-hidden="true" />
                <Link href={appRoutes.orders}>Đơn hàng</Link>
                <ChevronRight aria-hidden="true" />
                <Link href={appRoutes.orders}>Danh sách đơn</Link>
                <ChevronRight aria-hidden="true" />
                <strong>{String(order.code ?? order.id)}</strong>
              </nav>
              <div className="order-detail-title-row">
                <div className="order-detail-title">
                  <h1>Đơn {String(order.code ?? order.id)}</h1>
                  <span className={`orders-list-status status-${status.toLowerCase()}`}>
                    {statusLabels[status] ?? status}
                  </span>
                  <span className={`order-detail-badge priority-${priority.toLowerCase()}`}>
                    Ưu tiên: {priority}
                  </span>
                  {!order.stockPostedAt && status !== 'CANCELLED' ? (
                    <span className="order-detail-badge stock-warning">Chưa xuất kho</span>
                  ) : null}
                </div>
                <div className="order-detail-actions">
                  <button
                    disabled={!canAssign}
                    onClick={() => {
                      setAssignedUserId(String(delivery?.assignedTo ?? ''));
                      setAssignOpen(true);
                    }}
                    title={!delivery?.id ? 'Đơn chưa có thông tin giao hàng' : undefined}
                    type="button"
                  >
                    <ShieldAlert aria-hidden="true" /> Phân công giao hàng
                  </button>
                  <button
                    disabled={!canWrite || status !== 'DRAFT'}
                    title="Chỉ sửa được đơn đang chờ xác nhận"
                    type="button"
                  >
                    <Pencil aria-hidden="true" /> Sửa đơn
                  </button>
                  {permissions.includes('orders.cancel') &&
                  status !== 'CANCELLED' &&
                  status !== 'COMPLETED' ? (
                    <button className="danger" onClick={() => setCancelOpen(true)} type="button">
                      <XCircle aria-hidden="true" /> Hủy đơn
                    </button>
                  ) : null}
                </div>
              </div>
            </header>

            <section aria-label="Tiến trình đơn hàng" className="order-detail-timeline">
              {timeline.map(([key, title], index) => {
                const complete = index < progress;
                const active = index === progress && progress < timeline.length;

                return (
                  <div
                    className={`order-detail-step${complete ? ' is-complete' : ''}${active ? ' is-active' : ''}`}
                    key={key}
                  >
                    <span>{complete ? <Check aria-hidden="true" /> : index + 1}</span>
                    <strong>{title}</strong>
                    {index === 0 ? <small>{date(order.createdAt)}</small> : null}
                  </div>
                );
              })}
            </section>

            {transition.isError ? (
              <p className="order-detail-error" role="alert">
                {transition.error.message}
              </p>
            ) : null}
            <div className="order-detail-layout">
              <div className="order-detail-main">
                <section className="order-detail-card">
                  <div className="order-detail-card-heading">
                    <h2>Sản phẩm ({order.items?.length ?? 0})</h2>
                    <button disabled type="button">
                      <PackageCheck aria-hidden="true" /> Tạo YCSX
                    </button>
                  </div>
                  <div
                    aria-label="Bảng sản phẩm trong đơn"
                    className="order-detail-table-wrap"
                    role="region"
                    tabIndex={0}
                  >
                    <table className="order-detail-items-table">
                      <thead>
                        <tr>
                          <th>Sản phẩm</th>
                          <th>Xuất từ</th>
                          <th>SL</th>
                          <th>Đơn giá</th>
                          <th>Thành tiền trước thuế</th>
                          <th>Tồn kho</th>
                          <th>Nguồn hàng</th>
                        </tr>
                      </thead>
                      <tbody>
                        {order.items?.map((item) => (
                          <tr key={item.id}>
                            <td>
                              {item.itemName}
                              <small>{item.itemCode}</small>
                              {item.taxRate != null ? (
                                <small>Thuế GTGT {moneyFormat.format(Number(item.taxRate))}%</small>
                              ) : null}
                            </td>
                            <td>{String(item.warehouseName ?? '—')}</td>
                            <td>{item.quantity}</td>
                            <td>{money(item.unitPrice)}</td>
                            <td>
                              {money(Number(item.lineTotal ?? 0) - Number(item.taxAmount ?? 0))}
                            </td>
                            <td>
                              {order.stockPostedAt ? (
                                'Đã xuất kho'
                              ) : (
                                <span className="stock-warning">Chưa xuất kho</span>
                              )}
                            </td>
                            <td>{String(order.warehouseName ?? '—')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!order.items?.length ? (
                    <p className="order-detail-empty">Đơn hàng chưa có mặt hàng.</p>
                  ) : null}
                </section>

                <section className="order-detail-card order-detail-payment">
                  <div className="order-detail-card-heading">
                    <h2>Thanh toán</h2>
                    <span className="order-detail-badge">
                      {paid >= total ? 'Đã thanh toán' : 'Chưa thanh toán'}
                    </span>
                  </div>
                  <dl>
                    <div>
                      <dt>Tiền hàng trước thuế</dt>
                      <dd>{money(order.subtotal ?? total)}</dd>
                    </div>
                    {Number(order.discountAmount) > 0 ? (
                      <div>
                        <dt>Giảm giá</dt>
                        <dd>−{money(order.discountAmount)}</dd>
                      </div>
                    ) : null}
                    {Number(order.promotionDiscountAmount) > 0 ? (
                      <div>
                        <dt>Khuyến mãi</dt>
                        <dd>−{money(order.promotionDiscountAmount)}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>Thuế GTGT (VAT)</dt>
                      <dd>{money(order.taxAmount)}</dd>
                    </div>
                    {Number(order.shippingFee) > 0 ? (
                      <div>
                        <dt>Phí giao hàng</dt>
                        <dd>{money(order.shippingFee)}</dd>
                      </div>
                    ) : null}
                    {Number(order.roundingAdjustment) ? (
                      <div>
                        <dt>Làm tròn</dt>
                        <dd>{money(order.roundingAdjustment)}</dd>
                      </div>
                    ) : null}
                    <div className="order-detail-payment-total">
                      <dt>Tổng tiền</dt>
                      <dd>
                        <strong>{money(total)}</strong>
                      </dd>
                    </div>
                    <div>
                      <dt>Đã thu</dt>
                      <dd>{money(paid)}</dd>
                    </div>
                    <div className="order-detail-balance">
                      <dt>Còn phải thu</dt>
                      <dd>{money(remaining)}</dd>
                    </div>
                  </dl>
                </section>

                {nextAction[status] ? (
                  <div className="order-detail-workflow-actions">
                    <button
                      className="order-detail-primary-action"
                      disabled={transition.isPending || !canWrite}
                      onClick={() => {
                        if (status === 'CONFIRMED' || status === 'DRAFT') {
                          setPackingOpen(true);

                          return;
                        }

                        transition.mutate({ action: nextAction[status]! });
                      }}
                      type="button"
                    >
                      <PackageCheck aria-hidden="true" />{' '}
                      {status === 'DRAFT' || status === 'CONFIRMED' ? 'Đóng đơn' : 'Sẵn sàng giao'}
                    </button>
                  </div>
                ) : null}

                <section className="order-detail-card order-detail-history">
                  <div className="order-detail-card-heading">
                    <h2>Lịch sử đơn hàng</h2>
                    <span className="order-detail-badge">{order.history?.length ?? 0}</span>
                  </div>
                  {order.history?.map((event) => (
                    <div className="order-detail-history-entry" key={event.id}>
                      <span aria-hidden="true" />
                      <div>
                        <strong>{event.label}</strong>
                        <p>{[event.actorName, date(event.at)].filter(Boolean).join(' · ')}</p>
                      </div>
                    </div>
                  ))}
                  {!order.history?.length ? <p>Chưa có dữ liệu lịch sử cho đơn này.</p> : null}
                  {order.note ? <p className="order-detail-note">Ghi chú: {order.note}</p> : null}
                </section>
              </div>

              <aside className="order-detail-aside">
                <section className="order-detail-card">
                  <h2>Thông tin đơn</h2>
                  <dl>
                    <div>
                      <dt>Khách hàng</dt>
                      <dd>{customerName}</dd>
                    </div>
                    <div>
                      <dt>Nơi bán</dt>
                      <dd>{branchName}</dd>
                    </div>
                    <div>
                      <dt>Nguồn hàng</dt>
                      <dd>{String(order.warehouseName ?? '—')}</dd>
                    </div>
                    <div>
                      <dt>Người phụ trách</dt>
                      <dd>{String(order.responsibleName ?? '—')}</dd>
                    </div>
                    <div>
                      <dt>Người bán</dt>
                      <dd>{String(order.sellerName ?? '—')}</dd>
                    </div>
                    <div>
                      <dt>Nguồn đơn</dt>
                      <dd>{String(order.channel ?? 'Tạo tay')}</dd>
                    </div>
                    <div>
                      <dt>Hình thức nhận</dt>
                      <dd>{orderTypeLabels[type]}</dd>
                    </div>
                    <div>
                      <dt>Khách hẹn giao</dt>
                      <dd>{isPos ? 'Không có' : date(order.scheduledAt)}</dd>
                    </div>
                    <div>
                      <dt>Người tạo</dt>
                      <dd>
                        {String(order.creatorName ?? label(creator))}
                        <small>{date(order.createdAt)}</small>
                      </dd>
                    </div>
                  </dl>
                </section>
                <section className="order-detail-card">
                  <h2>{isPos ? 'Địa điểm bán' : 'Giao hàng'}</h2>
                  {isPos ? (
                    <dl>
                      <div>
                        <dt>Địa chỉ chi nhánh bán</dt>
                        <dd>{branchAddress}</dd>
                      </div>
                      <div>
                        <dt>Người giao hàng</dt>
                        <dd>Không có</dd>
                      </div>
                    </dl>
                  ) : (
                    <>
                      <dl>
                        <div>
                          <dt>Người nhận</dt>
                          <dd>{String(delivery?.recipientName ?? customerName)}</dd>
                        </div>
                        <div>
                          <dt>SĐT nhận</dt>
                          <dd>
                            {String(
                              delivery?.recipientPhone ??
                                order.customerPhone ??
                                customer?.phone ??
                                '—',
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt>Địa chỉ</dt>
                          <dd>{String(delivery?.deliveryAddress ?? 'Khách tới lấy')}</dd>
                        </div>
                      </dl>
                      <h3>Lần giao ({delivery ? 1 : 0})</h3>
                      {delivery ? (
                        <p>Nhân viên giao hàng {String(order.shipperName ?? 'Chưa phân công')}</p>
                      ) : null}
                      <p>
                        {delivery
                          ? `Trạng thái giao: ${String(delivery.status ?? 'Chưa giao')}`
                          : 'Chưa phân công nhân viên giao hàng.'}
                      </p>
                      {delivery?.status === 'FAILED' &&
                      typeof delivery.failureReason === 'string' ? (
                        <p className="break-words">Lý do giao thất bại: {delivery.failureReason}</p>
                      ) : null}
                    </>
                  )}
                  {paymentsQuery.isSuccess &&
                  remaining > 0 &&
                  permissions.includes('payments.write') &&
                  ['CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING'].includes(status) ? (
                    <button
                      className="btn"
                      type="button"
                      onClick={() => {
                        recordPayment.reset();
                        setPaymentMethod('CASH');
                        setPaymentKey(crypto.randomUUID());
                      }}
                    >
                      Ghi nhận thanh toán
                    </button>
                  ) : null}
                  {canComplete ? (
                    <button
                      className="btn"
                      type="button"
                      disabled={transition.isPending}
                      onClick={() => transition.mutate({ action: 'complete' })}
                    >
                      Hoàn thành đơn
                    </button>
                  ) : null}
                </section>
              </aside>
            </div>
          </>
        ) : null}
      </div>
    </ProtectedAuthShell>
  );
}
