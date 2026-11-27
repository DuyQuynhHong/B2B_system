import { Injectable } from '@nestjs/common';
import { conflict } from '../../common/http-errors.js';
import { RetailCore } from './retail-core.service.js';
import type { Input, Principal, Row, Transaction } from './retail.types.js';
import {
  allow,
  decimal,
  invalid,
  positive,
  requiredString,
  text,
  validate,
} from './retail.validation.js';

@Injectable()
export class PaymentProcessor {
  constructor(private readonly core: RetailCore) {}

  async balance(orderId: string, principal: Principal, transaction: Transaction) {
    const payments = await transaction.payment.findMany({
      where: {
        businessId: principal.businessId,
        orderId,
        status: { in: ['COMPLETED', 'CANCELLED'] },
      },
    });
    const refunds = await transaction.refund.findMany({
      where: { businessId: principal.businessId, orderId, status: 'COMPLETED' },
    });
    const paid = payments.reduce((total, payment) => total.plus(payment.amount), decimal(0));
    const refunded = refunds.reduce((total, refund) => total.plus(refund.amount), decimal(0));

    return { paid, refunded, net: paid.minus(refunded), payments, refunds };
  }

  async updateStatus(orderId: string, principal: Principal, transaction: Transaction) {
    const order = await this.core.get('Order', orderId, principal, transaction);
    const balance = await this.balance(orderId, principal, transaction);
    const status = balance.refunded.gt(0)
      ? balance.net.lte(0)
        ? 'REFUNDED'
        : 'PARTIALLY_REFUNDED'
      : balance.net.gte(decimal(order.totalAmount))
        ? 'PAID'
        : balance.net.gt(0)
          ? 'PARTIALLY_PAID'
          : 'UNPAID';

    await transaction.order.update({ where: { id: orderId }, data: { paymentStatus: status } });

    return balance;
  }

  async add(
    order: Row,
    body: Input,
    principal: Principal,
    transaction: Transaction,
    allowDraft = false,
    verifiedPayos = false,
  ) {
    if (!verifiedPayos) {
      const checkout = await transaction.posPayosCheckout.findUnique({
        where: {
          businessId_orderId: { businessId: principal.businessId, orderId: text(order, 'id') },
        },
        select: { status: true },
      });

      if (checkout?.status === 'PENDING') {
        throw conflict('PAYOS_PENDING', 'Đơn đang chờ xác nhận thanh toán từ payOS.');
      }
    }

    allow(body, [
      'method',
      'amount',
      'receivedAmount',
      'referenceNo',
      'idempotencyKey',
      'expectedTotal',
    ]);
    this.core.assertState(
      order,
      allowDraft
        ? ['DRAFT', 'CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING', 'COMPLETED']
        : ['CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING', 'COMPLETED'],
    );
    const idempotencyKey = requiredString(body, 'idempotencyKey', 120);
    const data = validate(
      'Payment',
      Object.fromEntries(
        Object.entries(body).filter(([key]) =>
          ['method', 'amount', 'receivedAmount', 'referenceNo'].includes(key),
        ),
      ),
      ['method', 'amount', 'receivedAmount', 'referenceNo'],
      ['method'],
    );
    const existing = await transaction.payment.findFirst({
      where: { businessId: principal.businessId, idempotencyKey },
    });

    if (existing) {
      if (
        existing.orderId !== order.id ||
        existing.method !== data.method ||
        (data.amount !== undefined && !existing.amount.eq(decimal(data.amount)))
      ) {
        throw conflict('IDEMPOTENCY_CONFLICT', 'This payment key belongs to a different request');
      }

      return existing;
    }

    const balance = await this.balance(text(order, 'id'), principal, transaction);
    const remaining = decimal(order.totalAmount).minus(balance.net);
    const amount = positive(data.amount ?? remaining, 'amount');

    if (amount.gt(remaining)) {
      throw conflict('PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the outstanding balance');
    }

    const now = new Date();

    if (data.method === 'CASH') {
      await this.core.cashPeriod(principal, text(order, 'branchId'), now, transaction);
      data.receivedAmount = decimal(data.receivedAmount ?? amount);

      if (decimal(data.receivedAmount).lt(amount)) {
        invalid('receivedAmount must cover the applied payment amount');
      }

      data.changeAmount = decimal(data.receivedAmount).minus(amount);
    } else if (data.receivedAmount !== undefined) {
      invalid('receivedAmount only applies to cash');
    }

    const payment = await this.core.model('Payment', transaction).create({
      data: {
        ...data,
        amount,
        businessId: principal.businessId,
        orderId: order.id,
        branchId: order.branchId,
        createdBy: principal.userId,
        status: 'COMPLETED',
        paymentDate: now,
        idempotencyKey,
      },
    });

    await this.updateStatus(text(order, 'id'), principal, transaction);

    return payment;
  }

  async refund(
    order: Row,
    amount: ReturnType<typeof decimal>,
    key: string,
    reason: string,
    principal: Principal,
    transaction: Transaction,
    returnId?: string,
    requestedMethod?: unknown,
  ) {
    const balance = await this.balance(text(order, 'id'), principal, transaction);

    if (amount.gt(balance.net) || amount.lt(0)) {
      throw conflict('REFUND_EXCEEDS_BALANCE', 'Refund exceeds the money still paid on the order');
    }

    let remaining = amount;
    const created: Row[] = [];

    for (const payment of balance.payments.filter((entry) => entry.status === 'COMPLETED')) {
      const previous = balance.refunds
        .filter((refund) => refund.paymentId === payment.id)
        .reduce((total, refund) => total.plus(refund.amount), decimal(0));
      const available = payment.amount.minus(previous);
      const value = available.lt(remaining) ? available : remaining;

      if (value.lte(0)) {
        continue;
      }

      const method = requestedMethod ?? payment.method;
      const validated = validate('Refund', { method }, ['method'], ['method']);

      if (method === 'CASH') {
        await this.core.cashPeriod(principal, text(order, 'branchId'), new Date(), transaction);
      }

      const row = await this.core.model('Refund', transaction).create({
        data: {
          businessId: principal.businessId,
          orderId: order.id,
          returnId,
          paymentId: payment.id,
          createdBy: principal.userId,
          method: validated.method,
          amount: value,
          status: 'COMPLETED',
          reason,
          refundedAt: new Date(),
          idempotencyKey: `${key}:${payment.id}`,
        },
      });

      created.push(row);
      remaining = remaining.minus(value);

      if (remaining.isZero()) {
        break;
      }
    }

    if (!remaining.isZero()) {
      throw conflict(
        'REFUND_UNAVAILABLE',
        'Available payment transactions cannot cover this refund',
      );
    }

    await this.updateStatus(text(order, 'id'), principal, transaction);

    return created;
  }
}
