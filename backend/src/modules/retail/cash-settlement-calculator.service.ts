import { Injectable } from '@nestjs/common';
import { RetailCore } from './retail-core.service.js';
import type { Principal, Transaction } from './retail.types.js';
import { decimal, invalid, sum, timestamp, uuid } from './retail.validation.js';

@Injectable()
export class CashSettlementCalculator {
  constructor(private readonly core: RetailCore) {}

  async preview(
    principal: Principal,
    branchId: string,
    start: Date,
    end: Date,
    openingCash: ReturnType<typeof decimal>,
    transaction: Transaction,
  ) {
    if (end <= start) {
      invalid('Settlement end must follow start');
    }

    const payments = await transaction.payment.findMany({
      where: {
        businessId: principal.businessId,
        branchId,
        method: 'CASH',
        status: { in: ['COMPLETED', 'CANCELLED'] },
        paymentDate: { gte: start, lt: end },
      },
    });
    const refunds = await transaction.refund.findMany({
      where: {
        businessId: principal.businessId,
        method: 'CASH',
        status: 'COMPLETED',
        payments: { orders: { branchId } },
        refundedAt: { gte: start, lt: end },
      },
    });
    const manual = await transaction.cashbookEntry.findMany({
      where: {
        businessId: principal.businessId,
        branchId,
        warehouseId: null,
        method: 'CASH',
        status: 'POSTED',
        occurredAt: { gte: start, lt: end },
      },
    });
    const received = sum(payments, 'amount');
    const refunded = sum(refunds, 'amount');
    const income = sum(
      manual.filter((row) => row.type === 'INCOME'),
      'amount',
    );
    const expense = sum(
      manual.filter((row) => row.type === 'EXPENSE'),
      'amount',
    );

    return {
      branchId,
      periodStart: start,
      periodEnd: end,
      openingCash,
      cashPayments: received,
      cashRefunds: refunded,
      manualIncome: income,
      manualExpense: expense,
      systemCash: openingCash.plus(received).minus(refunded).plus(income).minus(expense),
    };
  }

  async branch(principal: Principal, value: unknown, transaction: Transaction) {
    if (value || principal.branchId) {
      const id = uuid(value ?? principal.branchId, 'branchId');

      await this.core.reference('Branch', id, principal, transaction);

      return id;
    }

    const branches = await transaction.branch.findMany({
      where: { businessId: principal.businessId, status: 'ACTIVE' },
      take: 2,
    });

    if (branches.length !== 1) {
      return invalid('branchId is required when the business has multiple branches');
    }

    return branches[0]!.id;
  }

  dateBoundary(value: unknown, field: string) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(`${value}T00:00:00+07:00`);
    }

    return timestamp(value, field);
  }
}
