import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { allow, decimal, invalid, object, text, validate } from '../../retail/retail.validation.js';
import { STOCK_DOCUMENTS } from '../../retail/stock-documents.config.js';
import { StockDocuments } from '../../retail/stock-documents.service.js';
import * as Dto from './stock-adjustments.dto.js';
import * as Queries from './stock-adjustments.query.dto.js';

@Injectable()
export class StockAdjustmentsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly stockDocuments: StockDocuments,
  ) {}

  exportStockAdjustments(principal: Principal, query: Queries.StockAdjustmentQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listStockAdjustments(principal: Principal, query: Queries.StockAdjustmentQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createStockAdjustment(principal: Principal, body: Dto.CreateStockAdjustmentDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.createStockAdjustment',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const input = { ...body };
        const rawItems = input.items;
        const discount = input.discountAmount;

        delete input.items;
        delete input.discountAmount;
        const data = validate(model, input, config.fields, config.required);

        data.code ??= `${config.reference}_${randomUUID().slice(0, 8).toUpperCase()}`;

        if (discount !== undefined) {
          invalid('discountAmount is only valid for purchases');
        }

        await this.stockDocuments.locations(model, data, principal, transaction);
        const document = await this.core.model(model, transaction).create({
          data: { ...data, businessId: principal.businessId, createdBy: principal.userId },
        });

        if (rawItems !== undefined) {
          if (!Array.isArray(rawItems) || rawItems.length > 200) {
            invalid('items must be an array of at most 200 lines');
          }

          for (const line of rawItems as unknown[]) {
            await this.stockDocuments.line(config, document, object(line), principal, transaction);
          }
        }

        return this.stockDocuments.detail(config, text(document, 'id'), principal, transaction);
      },
    );
  }

  listStockAdjustmentInventoryTransactions(
    principal: Principal,
    id: string,
    query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const id = params.id!;

        await this.core.get(model, id, principal, transaction);

        return this.core.list(
          'InventoryTransaction',
          principal,
          query,
          { referenceType: config.reference, referenceId: id },
          transaction,
        );
      },
    );
  }

  confirmStockAdjustment(principal: Principal, id: string, body: Dto.ConfirmStockAdjustmentDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.confirmStockAdjustment',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'CONFIRMED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT']);
        await this.core.model(model, transaction).update({
          where: { id },
          data: {
            status: 'CONFIRMED',
            ...{ confirmedAt: new Date() },
            version: { increment: 1 },
          },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  cancelStockAdjustment(principal: Principal, id: string, body: Dto.CancelStockAdjustmentDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.cancelStockAdjustment',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, ['reason', 'restock']);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (document.status === 'CANCELLED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT', 'CONFIRMED']);

        if (document.status === 'IN_TRANSIT') {
          if (body.restock !== true) {
            invalid(
              'restock:true is required to confirm the goods physically returned to the source warehouse',
            );
          }

          await this.core.reference(
            'Warehouse',
            document.sourceWarehouseId,
            principal,
            transaction,
          );

          for (const line of lines) {
            await this.core.move(
              principal,
              transaction,
              text(document, 'sourceWarehouseId'),
              text(line, 'productId'),
              decimal(line.quantity),
              'REVERSAL_IN',
              config.reference,
              id,
              `transfer-cancel:${id}:${text(line, 'id')}`,
              decimal(line.unitCost),
              text(line, 'id'),
            );
          }
        }

        await this.core.model(model, transaction).update({
          where: { id },
          data: { status: 'CANCELLED', cancelledAt: new Date(), version: { increment: 1 } },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  addStockAdjustmentItem(principal: Principal, id: string, body: Dto.AddStockAdjustmentItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.addStockAdjustmentItem',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        this.core.assertState(document, ['DRAFT']);
        await this.stockDocuments.line(
          config,
          document,
          body,
          principal,
          transaction,
          params.itemId,
        );

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  postStockAdjustment(principal: Principal, id: string, body: Dto.PostStockAdjustmentDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.postStockAdjustment',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'POSTED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['CONFIRMED']);

        for (const line of lines) {
          const inventory = await this.core.stock(
            principal,
            text(document, 'warehouseId'),
            text(line, 'productId'),
            transaction,
          );

          if (
            inventory.version !== line.inventoryVersion ||
            !inventory.quantity.eq(decimal(line.systemQuantity))
          ) {
            throw conflict(
              'STALE_STOCK_COUNT',
              'Inventory changed since counting; create or update a fresh count',
            );
          }

          const difference = decimal(line.actualQuantity).minus(decimal(line.systemQuantity));

          if (!difference.isZero()) {
            await this.core.move(
              principal,
              transaction,
              text(document, 'warehouseId'),
              text(line, 'productId'),
              difference,
              difference.gt(0) ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
              config.reference,
              id,
              `adjustment:${id}:${text(line, 'id')}`,
              inventory.averageCost,
              text(line, 'id'),
            );
          }
        }

        await transaction.stockAdjustment.update({
          where: { id },
          data: { status: 'POSTED', postedAt: new Date(), version: { increment: 1 } },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  getStockAdjustment(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, params } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;
        const id = params.id!;

        await this.core.get(model, id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  updateStockAdjustment(principal: Principal, id: string, body: Dto.UpdateStockAdjustmentDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.updateStockAdjustment',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model, item, parent } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        this.core.assertState(document, ['DRAFT']);
        const input = { ...body };
        const rawItems = input.items;
        const discount = input.discountAmount;

        delete input.items;
        delete input.discountAmount;
        delete input.version;

        if (body.version !== undefined && body.version !== document.version) {
          throw conflict('STALE_DOCUMENT', 'Document was modified by another request');
        }

        const data = validate(
          model,
          input,
          config.fields.filter((field) => field !== 'code'),
        );
        const combined = { ...document, ...data };
        const existingItems = await this.stockDocuments.items(config, id, principal, transaction);
        const locationChanged = ['warehouseId', 'sourceWarehouseId', 'targetWarehouseId'].some(
          (field) => data[field] && data[field] !== document[field],
        );

        if (locationChanged && existingItems.length) {
          throw conflict('DOCUMENT_HAS_ITEMS', 'Remove draft lines before changing warehouses');
        }

        await this.stockDocuments.locations(model, combined, principal, transaction);

        if (discount !== undefined) {
          invalid('discountAmount is only valid for purchases');
          data.documentDiscountAmount = decimal(discount);
        }

        await this.core
          .model(model, transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (rawItems !== undefined) {
          if (!Array.isArray(rawItems) || rawItems.length > 200) {
            invalid('items must be an array of at most 200 lines');
          }

          await this.core
            .model(item, transaction)
            .deleteMany({ where: { businessId: principal.businessId, [parent]: id } });

          for (const line of rawItems as unknown[]) {
            await this.stockDocuments.line(config, combined, object(line), principal, transaction);
          }
        }

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  updateStockAdjustmentItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.UpdateStockAdjustmentItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.updateStockAdjustmentItem',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model, item, parent } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        this.core.assertState(document, ['DRAFT']);
        await this.core.child(item, params.itemId!, parent, id, principal, transaction);
        await this.stockDocuments.line(
          config,
          document,
          body,
          principal,
          transaction,
          params.itemId!,
        );

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  removeStockAdjustmentItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.RemoveStockAdjustmentItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-adjustments.removeStockAdjustmentItem',
          resource: 'StockAdjustment',
          model: 'StockAdjustment',
        },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model, item, parent } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        this.core.assertState(document, ['DRAFT']);
        await this.core.child(item, params.itemId!, parent, id, principal, transaction);
        await this.core.model(item, transaction).deleteMany({
          where: { id: params.itemId!, businessId: principal.businessId, [parent]: id },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }
}
