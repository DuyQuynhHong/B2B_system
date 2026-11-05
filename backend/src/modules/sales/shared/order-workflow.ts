import type { sales_order_status } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { salesOrderInclude, type SalesOrderDetail } from '../sales-orders/sales-order.response.js';
import type { SalesTx } from './sales-references.js';

export async function findSalesOrder(tx: SalesTx, id: string) {
  const row = await tx.sales_orders.findUnique({ where: { id }, include: salesOrderInclude });

  if (!row) {
    throw notFound('SALES_ORDER_NOT_FOUND', 'Sales order not found');
  }

  return row;
}

export async function lockSalesOrder(tx: SalesTx, id: string) {
  await tx.$queryRaw`SELECT id FROM sales_orders WHERE id = ${id}::uuid FOR UPDATE`;

  return findSalesOrder(tx, id);
}

export function requireOrderStatus(order: SalesOrderDetail, allowed: sales_order_status[]) {
  if (!allowed.includes(order.status)) {
    throw conflict(
      'SALES_ORDER_INVALID_STATUS',
      `This operation is not allowed for a ${order.status} sales order`,
    );
  }
}

export const fulfillableStatuses = [
  'CONFIRMED',
  'PROCESSING',
  'PARTIALLY_DELIVERED',
] satisfies sales_order_status[];
