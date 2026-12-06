'use client';

import { useQuery } from '@tanstack/react-query';
import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';
import { LoaderCircle, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes } from '@/lib/routes';
import { crmApi } from '../crm.api';
import { crmQueryKeys } from '../crm.queries';
import { WALK_IN_CUSTOMER_CODE, type Customer } from '../crm.types';

const paymentLabels: Record<string, string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  CARD: 'Thẻ',
  E_WALLET: 'Ví điện tử',
  OTHER: 'Khác',
};

const orderStatuses: Record<string, string> = {
  DRAFT: 'Nháp',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang xử lý',
  PACKING: 'Đang đóng gói',
  READY_TO_DELIVER: 'Chờ giao',
  DELIVERING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function customerMoney(value: number | string) {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(value))} đ`;
}

export function customerDate(value: string, dateOnly = false) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(dateOnly ? {} : { hour: '2-digit', minute: '2-digit' }),
  }).format(new Date(value));
}

export function GenderBadge({ gender }: { gender: Customer['gender'] }) {
  return gender ? (
    <span className={`customer-gender-badge gender-${gender.toLowerCase()}`}>
      {gender === 'MALE' ? 'Nam' : gender === 'FEMALE' ? 'Nữ' : 'Khác'}
    </span>
  ) : (
    <span>–</span>
  );
}

export function CustomerInlineDetail({
  customer,
  canManage,
  onEdit,
  onDelete,
}: {
  customer: Customer;
  canManage?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [tab, setTab] = useState<'information' | 'orders'>('information');
  const [page, setPage] = useState(1);
  const canReadOrders = useAuthStore(
    (state) => state.session?.user.permissions.includes('orders.read') ?? false,
  );
  const scope = useWorkspaceLocationFilters();
  const ordersQuery = useQuery({
    queryKey: [...crmQueryKeys.customer(customer.id), 'orders', page, scope],
    queryFn: () => crmApi.customerOrders(customer.id, page, scope),
    enabled: tab === 'orders',
  });
  const fields = [
    ['Mã khách hàng', customer.code],
    ['Họ và tên', customer.name],
    ['Số điện thoại', customer.phone || '–'],
    ['Email', customer.email || '–'],
    ['Giới tính', <GenderBadge key="gender" gender={customer.gender} />],
    ['Ngày sinh', customer.birthDate ? customerDate(customer.birthDate, true) : '–'],
    ['Ngày tạo', customerDate(customer.createdAt)],
    [
      'Tổng chi tiêu',
      <span className="customer-money" key="spent">
        {customerMoney(customer.totalSpent ?? 0)}
      </span>,
    ],
    ['Số đơn hàng', String(customer.orderCount ?? 0)],
    ['Địa chỉ', customer.address || '–'],
  ];

  return (
    <div className="customer-inline-detail">
      <div className="customer-detail-tabs" role="tablist" aria-label="Chi tiết khách hàng">
        <button
          type="button"
          role="tab"
          id={`information-tab-${customer.id}`}
          aria-controls={`information-panel-${customer.id}`}
          aria-selected={tab === 'information'}
          className={tab === 'information' ? 'is-active' : ''}
          onClick={() => setTab('information')}
        >
          Thông tin
        </button>
        <button
          type="button"
          role="tab"
          id={`orders-tab-${customer.id}`}
          aria-controls={`orders-panel-${customer.id}`}
          aria-selected={tab === 'orders'}
          className={tab === 'orders' ? 'is-active' : ''}
          onClick={() => setTab('orders')}
        >
          Lịch sử mua hàng <span>{customer.orderCount ?? 0}</span>
        </button>
      </div>
      {tab === 'information' ? (
        <dl
          className="customer-description"
          role="tabpanel"
          id={`information-panel-${customer.id}`}
          aria-labelledby={`information-tab-${customer.id}`}
        >
          {fields.map(([label, value]) => (
            <div
              key={String(label)}
              className={label === 'Địa chỉ' ? 'customer-detail-address' : ''}
            >
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div
          className="customer-orders"
          role="tabpanel"
          id={`orders-panel-${customer.id}`}
          aria-labelledby={`orders-tab-${customer.id}`}
        >
          {ordersQuery.isPending ? (
            <p className="customer-table-state" role="status">
              <LoaderCircle className="animate-spin" />
              Đang tải lịch sử mua hàng...
            </p>
          ) : ordersQuery.isError ? (
            <div className="customer-table-state" role="alert">
              <p>Không thể tải lịch sử mua hàng.</p>
              <button
                type="button"
                className="customer-text-button"
                onClick={() => void ordersQuery.refetch()}
              >
                Thử lại
              </button>
            </div>
          ) : !ordersQuery.data?.data.length ? (
            <div className="customer-table-state">Khách hàng chưa có đơn hàng.</div>
          ) : (
            <>
              <div
                className="customer-orders-scroll"
                role="region"
                aria-label="Bảng lịch sử mua hàng"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Mã đơn hàng</th>
                      <th>Ngày mua</th>
                      <th>Chi nhánh</th>
                      <th>Sản phẩm</th>
                      <th>Thanh toán</th>
                      <th>Trạng thái</th>
                      <th>Tổng tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordersQuery.data.data.map((order) => (
                      <DetailTableRow
                        href={canReadOrders ? appRoutes.orderDetail(order.id) : undefined}
                        key={order.id}
                      >
                        <td className="customer-order-code">
                          {canReadOrders ? (
                            <Link href={appRoutes.orderDetail(order.id)}>{order.code}</Link>
                          ) : (
                            order.code
                          )}
                        </td>
                        <td>{customerDate(order.orderDate)}</td>
                        <td>{order.branchName ?? '–'}</td>
                        <td>
                          {order.items.length
                            ? order.items.map((item) => (
                                <div className="customer-order-item" key={item.id}>
                                  {item.itemName}{' '}
                                  <span>× {Number(item.quantity).toLocaleString('vi-VN')}</span>
                                </div>
                              ))
                            : '–'}
                        </td>
                        <td>
                          {order.paymentMethods
                            .map((method) => paymentLabels[method] ?? method)
                            .join(', ') || '–'}
                        </td>
                        <td>
                          <span className="customer-order-status" data-status={order.status}>
                            {orderStatuses[order.status] ?? order.status}
                          </span>
                        </td>
                        <td>{customerMoney(order.totalAmount)}</td>
                      </DetailTableRow>
                    ))}
                  </tbody>
                </table>
              </div>
              {ordersQuery.data.meta.totalPages > 1 ? (
                <nav
                  aria-label="Phân trang lịch sử mua hàng"
                  className="customer-orders-pagination"
                >
                  <button
                    className="customer-page-button"
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Trước
                  </button>
                  <span>
                    Trang {page} / {ordersQuery.data.meta.totalPages}
                  </span>
                  <button
                    className="customer-page-button"
                    type="button"
                    disabled={page >= ordersQuery.data.meta.totalPages}
                    onClick={() => setPage(page + 1)}
                  >
                    Tiếp
                  </button>
                </nav>
              ) : null}
            </>
          )}
        </div>
      )}
      {canManage && customer.code !== WALK_IN_CUSTOMER_CODE ? (
        <div className="customer-detail-actions">
          <Button className="customer-button customer-button-danger" onClick={onDelete}>
            <Trash2 aria-hidden="true" />
            Xóa
          </Button>
          <Button className="customer-button" onClick={onEdit}>
            <Pencil aria-hidden="true" />
            Chỉnh sửa
          </Button>
        </div>
      ) : null}
    </div>
  );
}
