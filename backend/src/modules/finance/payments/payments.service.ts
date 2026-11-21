import { Injectable } from '@nestjs/common';
import { conflict } from '../../../common/http-errors.js';
import { PaymentProcessor } from '../../retail/payment-processor.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { allow, decimal, requiredString, sum, text } from '../../retail/retail.validation.js';
import * as Dto from './payments.dto.js';
import * as Queries from './payments.query.dto.js';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly paymentProcessor: PaymentProcessor,
  ) {}

  getPaymentSummary(principal: Principal, query: Queries.PaymentQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;
        const payments = (await this.core.list(
          'Payment',
          principal,
          query,
          { status: { in: ['COMPLETED', 'CANCELLED'] } },
          transaction,
          true,
        )) as Row[];
        const refunds = (await this.core.list(
          'Refund',
          principal,
          query,
          { status: 'COMPLETED' },
          transaction,
          true,
        )) as Row[];

        return {
          received: sum(payments, 'amount'),
          refunded: sum(refunds, 'amount'),
          net: sum(payments, 'amount').minus(sum(refunds, 'amount')),
        };
      },
    );
  }

  listPayments(principal: Principal, query: Queries.PaymentQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('Payment', principal, query, {}, transaction);
      },
    );
  }

  addOrderPayment(principal: Principal, orderId: string, body: Dto.AddOrderPaymentDto) {
    return this.transactions.run(
      principal,
      { params: { orderId }, body },
      {
        write: true,
        feature: 'FINANCE',
        audit: { action: 'payments.addOrderPayment', resource: 'Payment', model: 'Payment' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const order = await this.core.get('Order', params.orderId!, principal, transaction);

        return this.paymentProcessor.add(order, body, principal, transaction);
      },
    );
  }

  cancelPayment(principal: Principal, id: string, body: Dto.CancelPaymentDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FINANCE',
        audit: { action: 'payments.cancelPayment', resource: 'Payment', model: 'Payment' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;

        allow(body, ['reason', 'idempotencyKey']);
        const payment = await this.core.get('Payment', params.id!, principal, transaction);

        if (payment.status === 'CANCELLED') {
          return payment;
        }

        this.core.assertState(payment, ['COMPLETED']);
        const order = await this.core.get(
          'Order',
          text(payment, 'orderId'),
          principal,
          transaction,
        );

        if (order.status === 'COMPLETED') {
          throw conflict(
            'COMPLETED_SALE',
            'Use a return/refund document to reverse a completed sale',
          );
        }

        const reason = requiredString(body, 'reason', 2000);
        const key = requiredString(body, 'idempotencyKey', 120);
        const refunds = await transaction.refund.findMany({
          where: { businessId: principal.businessId, paymentId: params.id!, status: 'COMPLETED' },
        });
        const remaining = decimal(payment.amount).minus(
          refunds.reduce((total, refund) => total.plus(refund.amount), decimal(0)),
        );

        if (remaining.gt(0)) {
          const method = text(payment, 'method');

          if (method === 'CASH') {
            await this.core.cashPeriod(
              principal,
              text(payment, 'branchId'),
              new Date(),
              transaction,
            );
          }

          await this.core.model('Refund', transaction).create({
            data: {
              businessId: principal.businessId,
              orderId: payment.orderId,
              paymentId: payment.id,
              createdBy: principal.userId,
              method,
              amount: remaining,
              status: 'COMPLETED',
              reason,
              refundedAt: new Date(),
              idempotencyKey: key,
            },
          });
        }

        const canceled = await transaction.payment.update({
          where: { id: params.id! },
          data: {
            status: 'CANCELLED',
            cancelledAt: new Date(),
            cancellationReason: reason,
          },
        });

        await this.paymentProcessor.updateStatus(text(order, 'id'), principal, transaction);

        return canceled;
      },
    );
  }

  getPayment(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, params } = context;

        return this.core.get('Payment', params.id!, principal, transaction);
      },
    );
  }
}
