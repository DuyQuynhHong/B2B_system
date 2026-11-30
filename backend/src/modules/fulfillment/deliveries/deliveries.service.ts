import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { eligibleShippers, requireEligibleShipper } from '../../retail/delivery-assignee.js';
import { OrderWorkflow } from '../../retail/order-workflow.service.js';
import { PaymentProcessor } from '../../retail/payment-processor.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, Transaction } from '../../retail/retail.types.js';
import { allow, decimal, requiredString, text, validate } from '../../retail/retail.validation.js';
import * as Dto from './deliveries.dto.js';
import * as Queries from './deliveries.query.dto.js';

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly orders: OrderWorkflow,
    private readonly payments: PaymentProcessor,
  ) {}

  exportDeliveries(principal: Principal, query: Queries.DeliveryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.csv(
          'Delivery',
          (await this.core.list('Delivery', principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listMyDeliveries(principal: Principal, query: Queries.DeliveryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        const result = await this.core.list(
          'Delivery',
          principal,
          query,
          { assignedTo: principal.userId },
          transaction,
        );

        if (!(result instanceof PaginatedResult) || !result.data.length) {
          return result;
        }

        const orders = await transaction.order.findMany({
          where: {
            businessId: principal.businessId,
            id: { in: result.data.map((row) => text(row, 'orderId')) },
          },
          select: {
            id: true,
            code: true,
            status: true,
            totalAmount: true,
            payments: {
              select: {
                status: true,
                amount: true,
                refunds: { where: { status: 'COMPLETED' }, select: { amount: true } },
              },
            },
          },
        });
        const byId = new Map(orders.map((order) => [order.id, order]));

        return new PaginatedResult(
          result.data.map((row) => {
            const order = byId.get(text(row, 'orderId'))!;
            const net = order.payments.reduce((total, payment) => {
              const refunded = payment.refunds.reduce(
                (sum, refund) => sum.plus(refund.amount),
                decimal(0),
              );
              const paid =
                payment.status === 'COMPLETED' || payment.status === 'CANCELLED'
                  ? payment.amount
                  : decimal(0);

              return total.plus(paid).minus(refunded);
            }, decimal(0));
            const remaining = order.totalAmount.minus(net);

            return {
              ...row,
              orderCode: order.code,
              orderStatus: order.status,
              amountDue: (remaining.gt(0) ? remaining : decimal(0)).toString(),
            };
          }),
          result.meta,
        );
      },
    );
  }

  listDeliveries(principal: Principal, query: Queries.DeliveryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        const result = await this.core.list('Delivery', principal, query, {}, transaction);

        if (!(result instanceof PaginatedResult)) {
          return result;
        }

        const ids = [
          ...new Set(
            result.data.flatMap((row) =>
              typeof row.assignedTo === 'string' ? [row.assignedTo] : [],
            ),
          ),
        ];
        const shippers = ids.length
          ? await transaction.user.findMany({
              where: { businessId: principal.businessId, id: { in: ids } },
              select: { id: true, fullName: true },
            })
          : [];
        const names = new Map(shippers.map((shipper) => [shipper.id, shipper.fullName]));

        return new PaginatedResult(
          result.data.map((row) => ({
            ...row,
            shipperName: names.get(String(row.assignedTo)) ?? null,
          })),
          result.meta,
        );
      },
    );
  }

  listEligibleShippers(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const delivery = await this.core.get(
          'Delivery',
          context.params.id!,
          principal,
          transaction,
        );
        const order = await this.core.get(
          'Order',
          text(delivery, 'orderId'),
          principal,
          transaction,
        );

        return this.shippers(principal, text(order, 'branchId'), transaction);
      },
    );
  }

  listBranchShippers(principal: Principal, branchId: string) {
    return this.transactions.run(
      principal,
      { params: { branchId } },
      { write: false },
      async (_, transaction) => {
        await this.core.get('Branch', branchId, principal, transaction);

        return this.shippers(principal, branchId, transaction);
      },
    );
  }

  private shippers(principal: Principal, branchId: string, transaction: Transaction) {
    return transaction.user.findMany({
      where: eligibleShippers(principal.businessId, branchId),
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
  }

  createDelivery(principal: Principal, body: Dto.CreateDeliveryDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.createDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const data = validate(
          'Delivery',
          body,
          ['orderId', 'code', 'recipientName', 'recipientPhone', 'deliveryAddress', 'note'],
          ['orderId', 'recipientName', 'recipientPhone', 'deliveryAddress'],
        );
        const order = await this.core.get('Order', text(data, 'orderId'), principal, transaction);

        this.core.assertState(order, ['DRAFT', 'CONFIRMED', 'PACKING', 'READY_TO_DELIVER']);

        if (order.channel !== 'DELIVERY') {
          throw conflict('NOT_DELIVERY_ORDER', 'Only delivery orders can have a delivery record');
        }

        data.code ??= `DEL_${randomUUID().slice(0, 8).toUpperCase()}`;

        return this.core
          .model('Delivery', transaction)
          .create({ data: { ...data, businessId: principal.businessId } });
      },
    );
  }

  unassignDelivery(principal: Principal, id: string, body: Dto.UnassignDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.unassignDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);

        await this.core.get('Order', text(delivery, 'orderId'), principal, transaction);
        allow(body, []);
        this.core.assertState(delivery, ['ASSIGNED', 'FAILED']);

        return transaction.delivery.update({
          where: { id },
          data: { assignedTo: null, assignedAt: null, status: 'PENDING' },
        });
      },
    );
  }

  completeDelivery(principal: Principal, id: string, body: Dto.CompleteDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.completeDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);
        const order = await this.core.get(
          'Order',
          text(delivery, 'orderId'),
          principal,
          transaction,
        );

        if (
          delivery.assignedTo !== principal.userId &&
          !principal.permissions.includes('deliveries.assign')
        ) {
          throw forbidden(
            'DELIVERY_ASSIGNEE_REQUIRED',
            'Only the assignee or a delivery manager may perform this action',
          );
        }

        allow(body, []);

        if (delivery.status === 'DELIVERED') {
          return delivery;
        }

        this.core.assertState(delivery, ['DELIVERING']);
        const result = await transaction.delivery.update({
          where: { id },
          data: { status: 'DELIVERED', deliveredAt: new Date() },
        });
        const balance = await this.payments.updateStatus(text(order, 'id'), principal, transaction);

        if (balance.net.gte(decimal(order.totalAmount))) {
          await this.orders.complete(order, principal, transaction);
        }

        return result;
      },
    );
  }

  assignDelivery(principal: Principal, id: string, body: Dto.AssignDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.assignDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);
        const order = await this.core.get(
          'Order',
          text(delivery, 'orderId'),
          principal,
          transaction,
        );

        this.core.assertState(delivery, ['PENDING', 'ASSIGNED', 'FAILED']);
        const data = validate('Delivery', body, ['assignedTo'], ['assignedTo']);
        const shipperId = await requireEligibleShipper(
          transaction,
          principal.businessId,
          text(order, 'branchId'),
          text(data, 'assignedTo'),
        );

        return transaction.delivery.update({
          where: { id },
          data: {
            assignedTo: shipperId,
            status: 'ASSIGNED',
            assignedAt: new Date(),
          },
        });
      },
    );
  }

  cancelDelivery(principal: Principal, id: string, body: Dto.CancelDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.cancelDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);
        const order = await this.core.get(
          'Order',
          text(delivery, 'orderId'),
          principal,
          transaction,
        );

        await this.orders.cancel(order, body, principal, transaction);

        return this.core.get('Delivery', id, principal, transaction);
      },
    );
  }

  startDelivery(principal: Principal, id: string, body: Dto.StartDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.startDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);
        const order = await this.core.get(
          'Order',
          text(delivery, 'orderId'),
          principal,
          transaction,
        );

        if (
          delivery.assignedTo !== principal.userId &&
          !principal.permissions.includes('deliveries.assign')
        ) {
          throw forbidden(
            'DELIVERY_ASSIGNEE_REQUIRED',
            'Only the assignee or a delivery manager may perform this action',
          );
        }

        allow(body, []);

        if (delivery.status === 'DELIVERING') {
          return delivery;
        }

        this.core.assertState(delivery, ['ASSIGNED']);
        this.core.assertState(order, ['READY_TO_DELIVER', 'DELIVERING']);
        await this.orders.postStock(order, principal, transaction);
        await transaction.order.update({
          where: { id: text(order, 'id') },
          data: { status: 'DELIVERING' },
        });

        return transaction.delivery.update({
          where: { id },
          data: { status: 'DELIVERING', startedAt: new Date() },
        });
      },
    );
  }

  failDelivery(principal: Principal, id: string, body: Dto.FailDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.failDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);

        await this.core.get('Order', text(delivery, 'orderId'), principal, transaction);

        if (
          delivery.assignedTo !== principal.userId &&
          !principal.permissions.includes('deliveries.assign')
        ) {
          throw forbidden(
            'DELIVERY_ASSIGNEE_REQUIRED',
            'Only the assignee or a delivery manager may perform this action',
          );
        }

        allow(body, ['reason']);
        this.core.assertState(delivery, ['DELIVERING']);

        return transaction.delivery.update({
          where: { id },
          data: { status: 'FAILED', failureReason: requiredString(body, 'reason', 2000) },
        });
      },
    );
  }

  getDelivery(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);

        return delivery;
      },
    );
  }

  updateDelivery(principal: Principal, id: string, body: Dto.UpdateDeliveryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'deliveries.updateDelivery', resource: 'Delivery', model: 'Delivery' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const delivery = await this.core.get('Delivery', id, principal, transaction);

        this.core.assertState(delivery, ['PENDING', 'ASSIGNED', 'FAILED']);
        const data = validate('Delivery', body, [
          'recipientName',
          'recipientPhone',
          'deliveryAddress',
          'note',
        ]);

        return this.core.model('Delivery', transaction).update({ where: { id }, data });
      },
    );
  }
}
