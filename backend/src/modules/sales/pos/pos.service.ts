import { Injectable } from '@nestjs/common';
import { conflict } from '../../../common/http-errors.js';
import { OrderWorkflow } from '../../retail/order-workflow.service.js';
import { PaymentProcessor } from '../../retail/payment-processor.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal } from '../../retail/retail.types.js';
import { allow, decimal, invalid, object, validate } from '../../retail/retail.validation.js';
import * as Dto from './pos.dto.js';
import * as Queries from './pos.query.dto.js';

@Injectable()
export class PosService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly orderWorkflow: OrderWorkflow,
    private readonly payments: PaymentProcessor,
  ) {}

  searchPosProducts(principal: Principal, query: Queries.ProductQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('Product', principal, query, { status: 'ACTIVE' }, transaction);
      },
    );
  }

  listPosDrafts(principal: Principal, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list(
          'Order',
          principal,
          query,
          { channel: 'POS', status: 'DRAFT', createdBy: principal.userId },
          transaction,
        );
      },
    );
  }

  getPosContext(principal: Principal) {
    return this.transactions.run(
      principal,
      {},
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal } = context;

        return {
          branches: await this.core.rows('Branch', principal, { status: 'ACTIVE' }, transaction),
          warehouses: await this.core.rows(
            'Warehouse',
            principal,
            { status: 'ACTIVE' },
            transaction,
          ),
          settings: await transaction.businessSetting.findUnique({
            where: { businessId: principal.businessId },
          }),
          paymentMethods: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'],
        };
      },
    );
  }

  createPosOrder(principal: Principal, body: Dto.CreatePosOrderDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.createPosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        return this.orderWorkflow.createDraft(context, transaction, 'POS');
      },
    );
  }

  applyPosPromotion(principal: Principal, id: string, body: Dto.ApplyPosPromotionDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.applyPosPromotion', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate('Order', body, ['promotionId'], ['promotionId']);
        const promotion = await this.core.reference(
          'Promotion',
          data.promotionId,
          principal,
          transaction,
        );

        Object.assign(data, {
          promotionCode: promotion.code,
          promotionDiscountType: promotion.discountType,
          promotionDiscountValue: promotion.discountValue,
          promotionDiscountAmount: 0,
        });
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

  removePosPromotion(principal: Principal, id: string, body: Dto.RemovePosPromotionDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.removePosPromotion', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        allow(body, []);
        data = {
          promotionId: null,
          promotionCode: null,
          promotionDiscountType: null,
          promotionDiscountValue: null,
          promotionDiscountAmount: 0,
        };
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

  calculatePosOrder(principal: Principal, id: string, body: Dto.CalculatePosOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.calculatePosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        allow(body, []);
        this.core.assertState(order, ['DRAFT']);
        await this.orderWorkflow.calculate(id, principal, transaction, true);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  changePosLocation(principal: Principal, id: string, body: Dto.ChangePosLocationDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.changePosLocation', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate('Order', body, ['branchId', 'warehouseId'], ['branchId', 'warehouseId']);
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

  setPosCustomer(principal: Principal, id: string, body: Dto.SetPosCustomerDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.setPosCustomer', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate('Order', body, ['customerId'], ['customerId']);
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

  setPosDiscount(principal: Principal, id: string, body: Dto.SetPosDiscountDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.setPosDiscount', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate(
          'Order',
          body,
          ['discountType', 'discountValue'],
          ['discountType', 'discountValue'],
        );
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

  cancelPosOrder(principal: Principal, id: string, body: Dto.CancelPosOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.cancelPosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        return this.orderWorkflow.cancel(order, body, principal, transaction);
      },
    );
  }

  addPosItem(principal: Principal, id: string, body: Dto.AddPosItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.addPosItem', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        await this.orderWorkflow.line(order, body, principal, transaction, params.itemId);
        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  payPosOrder(principal: Principal, id: string, body: Dto.PayPosOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.payPosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        if (order.status === 'COMPLETED') {
          return this.orderWorkflow.detail(id, principal, transaction);
        }

        this.core.assertState(order, ['DRAFT', 'CONFIRMED']);

        if (order.status === 'DRAFT') {
          await this.orderWorkflow.calculate(id, principal, transaction, true);
        }

        const current = await this.core.get('Order', id, principal, transaction);

        if (
          body.expectedTotal !== undefined &&
          !decimal(body.expectedTotal).eq(decimal(current.totalAmount))
        ) {
          throw conflict(
            'PRICE_CHANGED',
            'Order total changed; recalculate and confirm the new total',
          );
        }

        if (decimal(current.totalAmount).gt(0)) {
          await this.payments.add(current, body, principal, transaction, true);
        } else {
          allow(body, ['idempotencyKey', 'expectedTotal', 'method', 'amount', 'receivedAmount']);
          await this.payments.updateStatus(id, principal, transaction);
        }

        const balance = await this.payments.balance(id, principal, transaction);

        if (balance.net.lt(decimal(current.totalAmount))) {
          throw conflict(
            'PAYMENT_INCOMPLETE',
            'POS checkout requires full payment; use the order workflow for partial payments',
          );
        }

        await this.orderWorkflow.postStock(current, principal, transaction);
        await transaction.order.update({
          where: { id },
          data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } },
        });

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  getPosOrder(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  updatePosItem(principal: Principal, id: string, itemId: string, body: Dto.UpdatePosItemDto) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.updatePosItem', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        await this.core.child('OrderItem', params.itemId!, 'orderId', id, principal, transaction);
        await this.orderWorkflow.line(order, body, principal, transaction, params.itemId!);
        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  removePosItem(principal: Principal, id: string, itemId: string, body: Dto.RemovePosItemDto) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.removePosItem', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        await this.core.child('OrderItem', params.itemId!, 'orderId', id, principal, transaction);
        allow(body, []);
        await transaction.orderItemComponent.deleteMany({
          where: { businessId: principal.businessId, orderItemId: params.itemId! },
        });
        await transaction.orderItem.deleteMany({
          where: { businessId: principal.businessId, id: params.itemId!, orderId: id },
        });
        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }
}
