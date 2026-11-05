import { conflict } from '../../../common/http-errors.js';
import { businessDate } from '../../../common/request-validation.js';
import { SalesDecimal } from '../shared/sales-calculation.js';
import type { SalesTx } from '../shared/sales-references.js';
import type { SalesOrderDetail } from './sales-order.response.js';

export async function orderPaymentSummary(tx: SalesTx, order: SalesOrderDetail) {
  const invoices = await tx.invoices.findMany({
    where: { sales_order_id: order.id, status: { notIn: ['DRAFT', 'VOID'] } },
    select: { total_amount: true, paid_amount: true, due_date: true },
  });
  const invoiced = invoices.reduce((sum, row) => sum.plus(row.total_amount), new SalesDecimal(0));
  const paid = invoices.reduce((sum, row) => sum.plus(row.paid_amount), new SalesDecimal(0));

  if (
    invoiced.gt(order.total_amount) ||
    paid.gt(invoiced) ||
    invoices.some((row) => row.paid_amount.gt(row.total_amount))
  ) {
    throw conflict(
      'ORDER_PAYMENT_MISMATCH',
      'Issued invoice amounts or payments exceed the order balance',
    );
  }

  const overdue = invoices.some(
    (row) => row.due_date < businessDate() && row.paid_amount.lt(row.total_amount),
  );
  const paymentStatus = overdue
    ? ('OVERDUE' as const)
    : paid.gte(order.total_amount)
      ? ('PAID' as const)
      : paid.gt(0)
        ? ('PARTIALLY_PAID' as const)
        : ('UNPAID' as const);

  return {
    salesOrderId: order.id,
    totalAmount: order.total_amount.toFixed(4),
    invoicedAmount: invoiced.toFixed(4),
    unbilledAmount: new SalesDecimal(order.total_amount).minus(invoiced).toFixed(4),
    paidAmount: paid.toFixed(4),
    outstandingAmount: new SalesDecimal(order.total_amount).minus(paid).toFixed(4),
    invoiceOutstandingAmount: invoiced.minus(paid).toFixed(4),
    paymentDueDate: order.payment_due_date?.toISOString().slice(0, 10) ?? null,
    paymentStatus,
  };
}
