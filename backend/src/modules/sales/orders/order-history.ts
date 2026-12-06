import type { Principal, Transaction } from '../../retail/retail.types.js';

const actions: Record<string, string> = {
  'orders.updateOrder': 'Cập nhật đơn',
  'orders.confirmOrder': 'Xác nhận đơn',
  'orders.startPacking': 'Bắt đầu đóng đơn',
  'orders.markReadyToDeliver': 'Đơn sẵn sàng giao',
  'orders.completeOrder': 'Hoàn thành đơn',
  'orders.cancelOrder': 'Hủy đơn',
  'deliveries.assignDelivery': 'Phân công nhân viên giao hàng',
  'deliveries.unassignDelivery': 'Bỏ phân công giao hàng',
  'deliveries.startDelivery': 'Bắt đầu giao hàng',
  'deliveries.completeDelivery': 'Giao hàng thành công',
  'deliveries.failDelivery': 'Giao hàng thất bại',
  'deliveries.cancelDelivery': 'Hủy giao hàng',
};

export async function readOrderHistory(transaction: Transaction, principal: Principal, id: string) {
  const record = await transaction.order.findUniqueOrThrow({
    where: { businessId_id: { businessId: principal.businessId, id } },
    select: {
      createdAt: true,
      completedAt: true,
      cancelledAt: true,
      stockPostedAt: true,
      users: { select: { fullName: true } },
      deliveries: { select: { id: true, assignedAt: true, startedAt: true, deliveredAt: true } },
      payments: {
        where: { status: { in: ['COMPLETED', 'CANCELLED'] } },
        select: {
          id: true,
          paymentDate: true,
          cancelledAt: true,
          users: { select: { fullName: true } },
        },
      },
      invoices: {
        select: { id: true, issuedAt: true },
      },
      returns: {
        select: { id: true, receivedAt: true, completedAt: true },
      },
    },
  });
  const audited = await transaction.auditLog.findMany({
    where: {
      businessId: principal.businessId,
      action: { in: Object.keys(actions) },
      OR: [
        { resource: 'Order', resourceId: id },
        ...(record.deliveries ? [{ resource: 'Delivery', resourceId: record.deliveries.id }] : []),
      ],
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 100,
    select: { id: true, action: true, createdAt: true, actor: { select: { fullName: true } } },
  });
  const events = audited.map((entry) => ({
    id: entry.id,
    label: actions[entry.action]!,
    at: entry.createdAt,
    actorName: entry.actor.fullName as string | null,
  }));
  const auditedActions = new Set(audited.map(({ action }) => action));
  const add = (key: string, label: string, at?: Date | null, actorName: string | null = null) => {
    if (at && !auditedActions.has(key)) {
      events.push({ id: key, label, at, actorName });
    }
  };

  add('created', 'Tạo đơn', record.createdAt, record.users.fullName);
  add('stock-posted', 'Xuất kho', record.stockPostedAt);
  add('orders.completeOrder', 'Hoàn thành đơn', record.completedAt);
  add('orders.cancelOrder', 'Hủy đơn', record.cancelledAt);
  add('deliveries.assignDelivery', 'Phân công nhân viên giao hàng', record.deliveries?.assignedAt);
  add('deliveries.startDelivery', 'Bắt đầu giao hàng', record.deliveries?.startedAt);
  add('deliveries.completeDelivery', 'Giao hàng thành công', record.deliveries?.deliveredAt);

  if (principal.permissions.includes('invoices.read')) {
    add('invoice-issued', 'Phát hành hóa đơn', record.invoices?.issuedAt);
  }

  if (principal.permissions.includes('payments.read')) {
    for (const payment of record.payments) {
      add(
        `payment-${payment.id}`,
        'Ghi nhận thanh toán',
        payment.paymentDate,
        payment.users.fullName,
      );
      add(`cancel-payment-${payment.id}`, 'Hủy thanh toán', payment.cancelledAt);
    }
  }

  if (principal.permissions.includes('returns.read')) {
    for (const returned of record.returns) {
      add(`receive-return-${returned.id}`, 'Nhận hàng hoàn', returned.receivedAt);
      add(`complete-return-${returned.id}`, 'Hoàn tất phiếu hoàn', returned.completedAt);
    }
  }

  return events.sort((first, second) => second.at.getTime() - first.at.getTime());
}
