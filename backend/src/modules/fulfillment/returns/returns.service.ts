import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { FulfillmentWorkflow } from '../../retail/fulfillment-workflow.service.js';
import { PaymentProcessor } from '../../retail/payment-processor.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  object,
  positive,
  requiredString,
  sum,
  text,
  validate,
} from '../../retail/retail.validation.js';
import * as Dto from './returns.dto.js';
import * as Queries from './returns.query.dto.js';

@Injectable()
export class ReturnsService {
  private readonly workflowStatuses = {
    REQUESTED: ['DRAFT'],
    INSPECTING: ['CONFIRMED', 'RECEIVED', 'PARTIALLY_REFUNDED', 'REFUNDED'],
    PROCESSED: ['COMPLETED'],
    CANCELLED: ['CANCELLED'],
  } as const;

  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly payments: PaymentProcessor,
    private readonly fulfillmentWorkflow: FulfillmentWorkflow,
  ) {}

  exportReturns(principal: Principal, query: Queries.SaleReturnQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        const { workflowStatus, ...filters } = query;
        const statusGroup = workflowStatus
          ? this.workflowStatuses[workflowStatus as keyof typeof this.workflowStatuses]
          : undefined;
        const extra = statusGroup ? { status: { in: [...statusGroup] } } : {};

        return this.core.csv(
          'SaleReturn',
          (await this.core.list(
            'SaleReturn',
            principal,
            filters,
            extra,
            transaction,
            true,
          )) as Row[],
          principal,
        );
      },
    );
  }

  listReturns(principal: Principal, query: Queries.SaleReturnQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        const { workflowStatus, ...filters } = query;
        const statusGroup = workflowStatus
          ? this.workflowStatuses[workflowStatus as keyof typeof this.workflowStatuses]
          : undefined;
        const extra = statusGroup ? { status: { in: [...statusGroup] } } : {};

        const result = (await this.core.list(
          'SaleReturn',
          principal,
          filters,
          extra,
          transaction,
        )) as PaginatedResult<Row>;
        const ids = result.data.map((entry) => text(entry, 'id'));
        const [quantities, orders] = await Promise.all([
          transaction.returnItem.groupBy({
            by: ['returnId'],
            where: { businessId: principal.businessId, returnId: { in: ids } },
            _sum: { quantity: true },
          }),
          transaction.order.findMany({
            where: {
              businessId: principal.businessId,
              id: { in: result.data.map((entry) => text(entry, 'orderId')) },
            },
            select: { id: true, code: true },
          }),
        ]);
        const quantityById = new Map(
          quantities.map((entry) => [entry.returnId, entry._sum.quantity]),
        );
        const orderCodes = new Map(orders.map((order) => [order.id, order.code]));

        return new PaginatedResult(
          result.data.map((entry) => ({
            ...entry,
            orderCode: orderCodes.get(text(entry, 'orderId')) ?? null,
            totalQuantity: quantityById.get(text(entry, 'id'))?.toString() ?? '0',
          })),
          result.meta,
        );
      },
    );
  }

  createReturn(principal: Principal, body: Dto.CreateReturnDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.createReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const input = { ...body };

        delete input.items;
        const data = validate(
          'SaleReturn',
          input,
          ['orderId', 'warehouseId', 'code', 'reason', 'note'],
          ['orderId', 'reason'],
        );
        const order = await this.core.get('Order', text(data, 'orderId'), principal, transaction);

        this.core.assertState(order, ['COMPLETED']);
        const balance = await this.payments.balance(text(order, 'id'), principal, transaction);

        if (balance.paid.lt(decimal(order.totalAmount))) {
          throw conflict(
            'SALE_NOT_FULLY_PAID',
            'Return workflow requires a fully paid original sale',
          );
        }

        data.warehouseId ??= order.warehouseId;
        await this.core.reference('Warehouse', data.warehouseId, principal, transaction);
        data.code ??= `RET_${randomUUID().slice(0, 8).toUpperCase()}`;
        const returned = await this.core.model('SaleReturn', transaction).create({
          data: {
            ...data,
            businessId: principal.businessId,
            createdBy: principal.userId,
          },
        });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 return lines');
          }

          for (const input of body.items as unknown[]) {
            await this.fulfillmentWorkflow.returnLine(
              returned,
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.fulfillmentWorkflow.calculateReturn(
          text(returned, 'id'),
          principal,
          transaction,
        );

        return this.fulfillmentWorkflow.returnDetail(text(returned, 'id'), principal, transaction);
      },
    );
  }

  listReturnInventoryTransactions(
    principal: Principal,
    id: string,
    query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;

        await this.core.get('SaleReturn', id, principal, transaction);

        return this.core.list(
          'InventoryTransaction',
          principal,
          query,
          { referenceType: 'RETURN', referenceId: id },
          transaction,
        );
      },
    );
  }

  completeReturn(principal: Principal, id: string, body: Dto.CompleteReturnDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.completeReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        allow(body, []);

        if (returned.status === 'COMPLETED') {
          return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
        }

        this.core.assertState(returned, ['RECEIVED', 'REFUNDED']);
        const refunds = await transaction.refund.findMany({
          where: { businessId: principal.businessId, returnId: id, status: 'COMPLETED' },
        });

        if (!sum(refunds, 'amount').eq(decimal(returned.refundAmount))) {
          throw conflict(
            'REFUND_INCOMPLETE',
            'Complete the required refund before completing this return',
          );
        }

        await transaction.saleReturn.update({
          where: { id },
          data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } },
        });

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  confirmReturn(principal: Principal, id: string, body: Dto.ConfirmReturnDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.confirmReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        allow(body, []);

        if (returned.status === 'CONFIRMED') {
          return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
        }

        this.core.assertState(returned, ['DRAFT']);
        const lines = await transaction.returnItem.findMany({
          where: { businessId: principal.businessId, returnId: id },
        });

        if (!lines.length) {
          throw conflict('EMPTY_RETURN', 'Return must contain at least one line');
        }

        for (const line of lines) {
          await this.fulfillmentWorkflow.returnLine(
            returned,
            { quantity: line.quantity.toString(), condition: line.condition },
            principal,
            transaction,
            line.id,
          );
        }

        await this.fulfillmentWorkflow.calculateReturn(id, principal, transaction);
        await transaction.saleReturn.update({
          where: { id },
          data: { status: 'CONFIRMED', version: { increment: 1 } },
        });

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  receiveReturn(principal: Principal, id: string, body: Dto.ReceiveReturnDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.receiveReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        allow(body, []);

        if (returned.receivedAt) {
          return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
        }

        this.core.assertState(returned, ['CONFIRMED']);
        const lines = await transaction.returnItem.findMany({
          where: { businessId: principal.businessId, returnId: id },
        });

        const receivingWarehouse = await this.core.get(
          'Warehouse',
          text(returned, 'warehouseId'),
          principal,
          transaction,
        );
        const hasDamagedItems = lines.some((line) =>
          ['DAMAGED', 'DEFECTIVE'].includes(line.condition),
        );
        const order =
          hasDamagedItems &&
          !receivingWarehouse.defaultDamagedWarehouseId &&
          !receivingWarehouse.isDamagedWarehouse
            ? await this.core.get('Order', text(returned, 'orderId'), principal, transaction)
            : null;
        const branch = order
          ? await this.core.get('Branch', text(order, 'branchId'), principal, transaction)
          : null;
        const damagedWarehouseId = receivingWarehouse.isDamagedWarehouse
          ? receivingWarehouse.id
          : (receivingWarehouse.defaultDamagedWarehouseId ?? branch?.defaultDamagedWarehouseId);
        const damagedWarehouse =
          hasDamagedItems && damagedWarehouseId
            ? await this.core.reference(
                'Warehouse',
                damagedWarehouseId,
                { ...principal, branchId: null },
                transaction,
              )
            : null;

        if (
          damagedWarehouse &&
          (!damagedWarehouse.isDamagedWarehouse ||
            (damagedWarehouse.branchId &&
              (damagedWarehouse.branchId !== (receivingWarehouse.branchId ?? order?.branchId) ||
                (principal.branchId && damagedWarehouse.branchId !== principal.branchId))))
        ) {
          invalid('Kho nhận hàng hỏng không phù hợp với chi nhánh của phiếu trả.');
        }

        for (const line of lines) {
          const warehouseId =
            line.condition === 'RESALABLE'
              ? receivingWarehouse.id
              : ['DAMAGED', 'DEFECTIVE'].includes(line.condition)
                ? damagedWarehouse?.id
                : null;

          if (!warehouseId) {
            continue;
          }

          const components = await transaction.orderItemComponent.findMany({
            where: { businessId: principal.businessId, orderItemId: line.orderItemId },
          });

          for (const component of components) {
            await this.core.move(
              line.condition !== 'RESALABLE' && damagedWarehouse && !damagedWarehouse.branchId
                ? { ...principal, branchId: null }
                : principal,
              transaction,
              String(warehouseId),
              component.productId,
              line.quantity.mul(component.quantityPerItem),
              'RETURN_IN',
              'RETURN',
              id,
              `return:${id}:${line.id}:${component.productId}`,
              component.unitCost,
              line.id,
            );
          }
        }

        await transaction.saleReturn.update({
          where: { id },
          data: { status: 'RECEIVED', receivedAt: new Date(), version: { increment: 1 } },
        });

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  refundReturn(principal: Principal, id: string, body: Dto.RefundReturnDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.refundReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        allow(body, ['amount', 'method', 'idempotencyKey']);
        this.core.assertState(returned, [
          'RECEIVED',
          'PARTIALLY_REFUNDED',
          'REFUNDED',
          'COMPLETED',
        ]);
        const key = requiredString(body, 'idempotencyKey', 120);
        const old = await transaction.refund.findMany({
          where: { businessId: principal.businessId, idempotencyKey: { startsWith: `${key}:` } },
        });

        if (old.length) {
          if (
            old.some((row) => row.returnId !== id) ||
            (body.amount !== undefined && !sum(old, 'amount').eq(decimal(body.amount)))
          ) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'Refund key belongs to another request');
          }

          return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
        }

        const refunded = await transaction.refund.findMany({
          where: { businessId: principal.businessId, returnId: id, status: 'COMPLETED' },
        });
        const outstanding = decimal(returned.refundAmount).minus(sum(refunded, 'amount'));

        if (outstanding.isZero()) {
          return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
        }

        const amount = positive(body.amount ?? outstanding, 'amount');

        if (amount.gt(outstanding)) {
          throw conflict(
            'REFUND_EXCEEDS_RETURN',
            'Refund exceeds the remaining amount for this return',
          );
        }

        const order = await this.core.get(
          'Order',
          text(returned, 'orderId'),
          principal,
          transaction,
        );

        await this.payments.refund(
          order,
          amount,
          key,
          text(returned, 'reason'),
          principal,
          transaction,
          id,
          body.method,
        );
        await transaction.saleReturn.update({
          where: { id },
          data: { status: amount.eq(outstanding) ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
        });

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  cancelReturn(principal: Principal, id: string, body: Dto.CancelReturnDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.cancelReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        allow(body, ['reason']);

        if (returned.status === 'CANCELLED') {
          return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
        }

        this.core.assertState(returned, ['DRAFT', 'CONFIRMED']);
        await transaction.saleReturn.update({
          where: { id },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
        });

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  addReturnItem(principal: Principal, id: string, body: Dto.AddReturnItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.addReturnItem', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        this.core.assertState(returned, ['DRAFT']);
        await this.fulfillmentWorkflow.returnLine(
          returned,
          body,
          principal,
          transaction,
          params.itemId,
        );
        await this.fulfillmentWorkflow.calculateReturn(id, principal, transaction);

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  getReturn(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.get('SaleReturn', id, principal, transaction);

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  updateReturn(principal: Principal, id: string, body: Dto.UpdateReturnDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.updateReturn', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        this.core.assertState(returned, ['DRAFT']);
        const data = validate('SaleReturn', body, ['reason', 'warehouseId', 'note']);

        await this.core.references('SaleReturn', data, principal, transaction);

        return this.core
          .model('SaleReturn', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });
      },
    );
  }

  updateReturnItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.UpdateReturnItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.updateReturnItem', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        this.core.assertState(returned, ['DRAFT']);
        await this.core.child('ReturnItem', params.itemId!, 'returnId', id, principal, transaction);
        await this.fulfillmentWorkflow.returnLine(
          returned,
          body,
          principal,
          transaction,
          params.itemId!,
        );
        await this.fulfillmentWorkflow.calculateReturn(id, principal, transaction);

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }

  removeReturnItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.RemoveReturnItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'returns.removeReturnItem', resource: 'SaleReturn', model: 'SaleReturn' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const returned = await this.core.get('SaleReturn', id, principal, transaction);

        this.core.assertState(returned, ['DRAFT']);
        await this.core.child('ReturnItem', params.itemId!, 'returnId', id, principal, transaction);
        allow(body, []);
        await transaction.returnItem.deleteMany({
          where: { businessId: principal.businessId, returnId: id, id: params.itemId! },
        });
        await this.fulfillmentWorkflow.calculateReturn(id, principal, transaction);

        return this.fulfillmentWorkflow.returnDetail(id, principal, transaction);
      },
    );
  }
}
