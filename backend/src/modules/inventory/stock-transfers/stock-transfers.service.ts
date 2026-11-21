import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { allow, decimal, invalid, object, text, validate } from '../../retail/retail.validation.js';
import { STOCK_DOCUMENTS } from '../../retail/stock-documents.config.js';
import { StockDocuments } from '../../retail/stock-documents.service.js';
import * as Dto from './stock-transfers.dto.js';
import * as Queries from './stock-transfers.query.dto.js';

@Injectable()
export class StockTransfersService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly stockDocuments: StockDocuments,
  ) {}

  exportStockTransfers(principal: Principal, query: Queries.StockTransferQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listStockTransfers(principal: Principal, query: Queries.StockTransferQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createStockTransfer(principal: Principal, body: Dto.CreateStockTransferDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.createStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;
        const input = { ...body };
        const rawItems = input.items;
        const discount = input.discountAmount;

        delete input.items;
        delete input.discountAmount;
        const data = validate(model, input, config.fields, config.required);

        data.code ??= `${config.reference}_${randomUUID().slice(0, 8).toUpperCase()}`;
        data['transferDate'] ??= new Date();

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

  listStockTransferInventoryTransactions(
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
        const config = STOCK_DOCUMENTS.StockTransfer!;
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

  receiveStockTransfer(principal: Principal, id: string, body: Dto.ReceiveStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.receiveStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'RECEIVED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['IN_TRANSIT']);
        await this.core.reference('Warehouse', document.targetWarehouseId, principal, transaction);

        for (const line of lines) {
          await this.core.move(
            principal,
            transaction,
            text(document, 'targetWarehouseId'),
            text(line, 'productId'),
            decimal(line.quantity),
            'TRANSFER_IN',
            config.reference,
            id,
            `transfer-in:${id}:${text(line, 'id')}`,
            decimal(line.unitCost),
            text(line, 'id'),
          );
        }

        await transaction.stockTransfer.update({
          where: { id },
          data: { status: 'RECEIVED', receivedAt: new Date(), version: { increment: 1 } },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  cancelStockTransfer(principal: Principal, id: string, body: Dto.CancelStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.cancelStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, ['reason', 'restock']);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (document.status === 'CANCELLED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT', 'IN_TRANSIT']);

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

  addStockTransferItem(principal: Principal, id: string, body: Dto.AddStockTransferItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.addStockTransferItem',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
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

  checkStockTransfer(principal: Principal, id: string, body: Dto.CheckStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.checkStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        this.core.assertState(document, ['DRAFT']);
        const stocks: Row[] = [];

        for (const line of lines) {
          const inventory = await this.core.stock(
            principal,
            text(document, 'sourceWarehouseId'),
            text(line, 'productId'),
            transaction,
          );
          const available = inventory.quantity.minus(inventory.reservedQuantity);

          stocks.push({
            productId: line.productId,
            requested: line.quantity,
            available,
            sufficient: available.gte(decimal(line.quantity)),
          });
        }

        return { available: stocks.every((stock) => stock.sufficient), items: stocks };
      },
    );
  }

  sendStockTransfer(principal: Principal, id: string, body: Dto.SendStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.sendStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'IN_TRANSIT') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT']);
        await this.core.reference('Warehouse', document.sourceWarehouseId, principal, transaction);

        for (const line of lines) {
          const inventory = await this.core.stock(
            principal,
            text(document, 'sourceWarehouseId'),
            text(line, 'productId'),
            transaction,
          );

          await transaction.stockTransferItem.update({
            where: { id: text(line, 'id') },
            data: { unitCost: inventory.averageCost },
          });
          await this.core.move(
            principal,
            transaction,
            text(document, 'sourceWarehouseId'),
            text(line, 'productId'),
            decimal(line.quantity).negated(),
            'TRANSFER_OUT',
            config.reference,
            id,
            `transfer-out:${id}:${text(line, 'id')}`,
            inventory.averageCost,
            text(line, 'id'),
          );
        }

        await transaction.stockTransfer.update({
          where: { id },
          data: { status: 'IN_TRANSIT', sentAt: new Date(), version: { increment: 1 } },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  getStockTransfer(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, params } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;
        const id = params.id!;

        await this.core.get(model, id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  updateStockTransfer(principal: Principal, id: string, body: Dto.UpdateStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.updateStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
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

  updateStockTransferItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.UpdateStockTransferItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.updateStockTransferItem',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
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

  removeStockTransferItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.RemoveStockTransferItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.removeStockTransferItem',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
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
