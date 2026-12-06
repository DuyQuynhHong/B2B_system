import { Injectable } from '@nestjs/common';
import { conflict, forbidden, notFound } from '../../../common/http-errors.js';
import { assertPosDiscountPermission, OrderWorkflow } from '../../retail/order-workflow.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row } from '../../retail/retail.types.js';
import { allow, invalid, object, validate } from '../../retail/retail.validation.js';
import * as Dto from './orders.dto.js';
import { readOrderHistory } from './order-history.js';
import * as Queries from './orders.query.dto.js';

@Injectable()
export class OrdersService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly orderWorkflow: OrderWorkflow,
  ) {}

  exportOrders(principal: Principal, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, query } = context;
        const { responsibleId, orderType, ...filters } = query;

        return this.core.csv(
          'Order',
          (await this.core.list(
            'Order',
            principal,
            filters,
            this.orderFilters(responsibleId, orderType),
            transaction,
            true,
          )) as Row[],
          principal,
        );
      },
    );
  }

  listOrders(principal: Principal, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, query } = context;

        const { responsibleId, orderType, ...filters } = query;

        return this.core.list(
          'Order',
          principal,
          filters,
          this.orderFilters(responsibleId, orderType),
          transaction,
        );
      },
    );
  }

  private orderFilters(responsibleId: unknown, orderType: unknown): Input {
    const filters: Input = {};

    if (responsibleId) {
      filters.OR = [{ responsibleId }, { responsibleId: null, createdBy: responsibleId }];
    }

    if (orderType === 'POS') {
      filters.channel = 'POS';
    } else if (orderType === 'PICKUP' || orderType === 'DELIVERY') {
      filters.channel = 'DELIVERY';
      filters.fulfillmentType = orderType;
    }

    return filters;
  }

  listOrderStaff(principal: Principal, branchId: string) {
    return this.transactions.run(
      principal,
      { params: { branchId } },
      { write: false },
      (_, transaction) => this.orderWorkflow.staffOptions(branchId, principal, transaction),
    );
  }

  createOrder(principal: Principal, body: Dto.CreateOrderDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.createOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        return this.orderWorkflow.createDraft(context, transaction, 'DELIVERY');
      },
    );
  }

  listOrderInventoryTransactions(
    principal: Principal,
    id: string,
    query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, query, params } = context;
        const id = params.id!;

        await this.core.get('Order', id, principal, transaction);
        const [model, filter] = [
          'InventoryTransaction',
          { referenceType: 'ORDER', referenceId: id },
        ]!;

        return this.core.list(model, principal, query, filter, transaction);
      },
    );
  }

  markReadyToDeliver(principal: Principal, id: string, body: Dto.MarkReadyToDeliverDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.markReadyToDeliver', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        allow(body, []);
        const target = 'READY_TO_DELIVER';

        if (order.status !== target) {
          this.core.assertState(order, ['PACKING']);
          await transaction.order.update({
            where: { id },
            data: { status: target, version: { increment: 1 } },
          });
        }

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  startPacking(principal: Principal, id: string, body: Dto.StartPackingDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.startPacking', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);
        const packingNote = typeof body.note === 'string' ? body.note.trim() : '';

        allow(body, ['note']);
        const target = 'PACKING';

        if (order.status !== target) {
          this.core.assertState(order, ['CONFIRMED']);
          await transaction.order.update({
            where: { id },
            data: {
              status: target,
              note: packingNote
                ? [order.note, `Đóng gói: ${packingNote}`].filter(Boolean).join('\n')
                : undefined,
              version: { increment: 1 },
            },
          });
        }

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  completeOrder(principal: Principal, id: string, body: Dto.CompleteOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.completeOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        allow(body, []);

        return this.orderWorkflow.complete(order, principal, transaction);
      },
    );
  }

  listOrderPayments(principal: Principal, id: string, query: Queries.PaymentQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, query, params } = context;
        const id = params.id!;

        await this.core.get('Order', id, principal, transaction);
        const [model, filter] = ['Payment', { orderId: id }]!;

        return this.core.list(model, principal, query, filter, transaction);
      },
    );
  }

  getOrderDelivery(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel === 'POS') {
          return null;
        }

        const [model, filter] = ['Delivery', { orderId: id }]!;

        return this.core
          .model(model, transaction)
          .findFirst({ where: { ...this.core.scope(model, principal), ...filter } });
      },
    );
  }

  confirmOrder(principal: Principal, id: string, body: Dto.ConfirmOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.confirmOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        allow(body, []);

        if (order.status === 'CONFIRMED') {
          return this.orderWorkflow.detail(id, principal, transaction);
        }

        this.core.assertState(order, ['DRAFT']);
        await this.orderWorkflow.calculate(id, principal, transaction, true);
        await this.orderWorkflow.reserve(id, principal, transaction);
        await transaction.order.update({
          where: { id },
          data: { status: 'CONFIRMED', version: { increment: 1 } },
        });

        await this.orderWorkflow.ensureInvoice(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  listOrderReturns(principal: Principal, id: string, query: Queries.SaleReturnQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, query, params } = context;
        const id = params.id!;

        await this.core.get('Order', id, principal, transaction);
        const [model, filter] = ['SaleReturn', { orderId: id }]!;

        return this.core.list(model, principal, query, filter, transaction);
      },
    );
  }

  getOrderInvoice(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.get('Order', id, principal, transaction);
        const [model, filter] = ['Invoice', { orderId: id }]!;

        return this.core
          .model(model, transaction)
          .findFirst({ where: { ...this.core.scope(model, principal), ...filter } });
      },
    );
  }

  cancelOrder(principal: Principal, id: string, body: Dto.CancelOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.cancelOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        return this.orderWorkflow.cancel(order, body, principal, transaction);
      },
    );
  }

  getOrder(principal: Principal, id: string, query: Queries.OrderDetailQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'SALES' },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;

        const order = await this.core.get('Order', id, principal, transaction);

        if (
          (query.branchId && query.branchId !== order.branchId) ||
          (query.warehouseId && query.warehouseId !== order.warehouseId)
        ) {
          throw notFound('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng tại địa điểm đang chọn.');
        }

        const detail = await this.orderWorkflow.detail(id, principal, transaction);

        return query.history === 'true'
          ? { ...detail, history: await readOrderHistory(transaction, principal, id) }
          : detail;
      },
    );
  }

  updateOrder(principal: Principal, id: string, body: Dto.UpdateOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'orders.updateOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};
        const input = { ...body };

        delete input.items;
        delete input.version;
        data = validate('Order', input, [
          'branchId',
          'warehouseId',
          'customerId',
          'note',
          'discountType',
          'discountValue',
        ]);

        if (order.channel === 'POS') {
          if (!principal.permissions.includes('pos.write')) {
            throw forbidden('PERMISSION_DENIED', 'Bạn không có quyền sửa đơn bán tại quầy.');
          }

          if (data.discountType !== undefined || data.discountValue !== undefined) {
            assertPosDiscountPermission(principal, data.discountValue ?? order.discountValue);
          }

          if (data.customerId === null) {
            data.customerId = await this.orderWorkflow.walkInCustomerId(principal, transaction);
          }
        }

        if (body.version !== undefined && body.version !== order.version) {
          throw conflict('STALE_ORDER', 'Order was changed by another request');
        }

        await this.orderWorkflow.location({ ...order, ...data }, principal, transaction);
        await this.core.references('Order', data, principal, transaction);
        await this.core
          .model('Order', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 lines');
          }

          const old = await transaction.orderItem.findMany({
            where: { businessId: principal.businessId, orderId: id },
            select: { id: true },
          });

          await transaction.orderItemComponent.deleteMany({
            where: {
              businessId: principal.businessId,
              orderItemId: { in: old.map((line) => line.id) },
            },
          });
          await transaction.orderItem.deleteMany({
            where: { businessId: principal.businessId, orderId: id },
          });

          for (const input of body.items as unknown[]) {
            await this.orderWorkflow.line(
              { ...order, ...data },
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }
}
