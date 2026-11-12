import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict } from '../../../common/http-errors.js';
import { businessDate, calendarDate } from '../../../common/request-validation.js';
import { mapInvoice } from './invoice.response.js';
import { SalesDecimal as Decimal } from '../../sales/shared/sales-calculation.js';

export interface ReceivablesQuery {
  customerId?: string;
  overdueOnly?: boolean;
  asOfDate?: string;
}

async function invoiceBalances(tx: Prisma.TransactionClient, query: ReceivablesQuery = {}) {
  const asOf = query.asOfDate ?? businessDate().toISOString().slice(0, 10);
  const day = calendarDate(asOf);
  const paymentEnd = new Date(new Date(asOf + 'T00:00:00+07:00').getTime() + 86400000);
  const invoices = await tx.invoices.findMany({
    where: {
      customer_id: query.customerId,
      status: { in: ['ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'] },
      invoice_date: { lte: day },
    },
    orderBy: [{ invoice_date: 'asc' }, { id: 'asc' }],
    include: {
      customers: { select: { id: true, name: true } },
      payment_allocations: {
        where: { payments: { status: 'COMPLETED', payment_date: { lt: paymentEnd } } },
        select: { amount: true },
      },
    },
  });

  return invoices.map((row) => {
    const paid = row.payment_allocations.reduce(
      (sum, allocation) => sum.plus(allocation.amount),
      new Decimal(0),
    );

    if (paid.gt(row.total_amount) || (day >= businessDate() && !paid.eq(row.paid_amount))) {
      throw conflict(
        'RECEIVABLE_PAYMENT_MISMATCH',
        'Completed payment allocations and invoice balances do not reconcile',
      );
    }

    return {
      row,
      paid,
      outstanding: new Decimal(row.total_amount).minus(paid),
      overdue: row.due_date < day,
    };
  });
}

export async function readReceivables(tx: Prisma.TransactionClient, query: ReceivablesQuery = {}) {
  const balances = await invoiceBalances(tx, query);
  const customers = new Map<
    string,
    {
      customerId: string;
      customerName: string;
      outstanding: InstanceType<typeof Decimal>;
      overdue: InstanceType<typeof Decimal>;
    }
  >();
  let totalReceivable = new Decimal(0);
  let overdueReceivable = new Decimal(0);

  for (const { row, outstanding, overdue } of balances) {
    if (outstanding.isZero() || (query.overdueOnly && !overdue)) {
      continue;
    }

    const customer = customers.get(row.customer_id) ?? {
      customerId: row.customer_id,
      customerName: row.customers.name,
      outstanding: new Decimal(0),
      overdue: new Decimal(0),
    };

    customer.outstanding = customer.outstanding.plus(outstanding);
    totalReceivable = totalReceivable.plus(outstanding);

    if (overdue) {
      customer.overdue = customer.overdue.plus(outstanding);
      overdueReceivable = overdueReceivable.plus(outstanding);
    }

    customers.set(row.customer_id, customer);
  }

  return {
    totalReceivable: totalReceivable.toFixed(4),
    overdueReceivable: overdueReceivable.toFixed(4),
    customers: [...customers.values()]
      .sort((a, b) => a.customerId.localeCompare(b.customerId))
      .map((row) => ({
        customerId: row.customerId,
        customerName: row.customerName,
        outstandingAmount: row.outstanding.toFixed(4),
        overdueAmount: row.overdue.toFixed(4),
      })),
  };
}

export async function readCustomerReceivables(tx: Prisma.TransactionClient, customerId: string) {
  const balances = await invoiceBalances(tx, { customerId });
  const sum = (get: (row: (typeof balances)[number]) => InstanceType<typeof Decimal>) =>
    balances.reduce((total, row) => total.plus(get(row)), new Decimal(0)).toFixed(4);

  return {
    customerId,
    issuedAmount: sum(({ row }) => new Decimal(row.total_amount)),
    paidAmount: sum(({ paid }) => paid),
    outstandingAmount: sum(({ outstanding }) => outstanding),
    overdueAmount: sum(({ outstanding, overdue }) => (overdue ? outstanding : new Decimal(0))),
    invoices: balances.map(({ row }) => mapInvoice(row)),
  };
}
