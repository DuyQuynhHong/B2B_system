import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { allow, decimal, invalid, object, text, validate } from '../../retail/retail.validation.js';
import { STOCK_DOCUMENTS } from '../../retail/stock-documents.config.js';
import { StockDocuments } from '../../retail/stock-documents.service.js';
import * as Dto from './purchases.dto.js';
import * as Queries from './purchases.query.dto.js';

@Injectable()
export class PurchasesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly stockDocuments: StockDocuments,
  ) {}

  exportPurchases(principal: Principal, query: Queries.PurchaseQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model } = config;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listPurchases(principal: Principal, query: Queries.PurchaseQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model } = config;

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createPurchase(principal: Principal, body: Dto.CreatePurchaseDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.createPurchase', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model } = config;
        const input = { ...body };
        const rawItems = input.items;
        const discount = input.discountAmount;

        delete input.items;
        delete input.discountAmount;
        const data = validate(model, input, config.fields, config.required);

        data.code ??= `${config.reference}_${randomUUID().slice(0, 8).toUpperCase()}`;
        data['purchaseDate'] ??= new Date();
        data.documentDiscountAmount = decimal(discount ?? 0);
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

        await this.stockDocuments.recalculatePurchaseTotals(
          text(document, 'id'),
          principal,
          transaction,
        );

        return this.stockDocuments.detail(config, text(document, 'id'), principal, transaction);
      },
    );
  }

  listPurchaseInventoryTransactions(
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
        const config = STOCK_DOCUMENTS['Purchase']!;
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

  calculatePurchase(principal: Principal, id: string, body: Dto.CalculatePurchaseDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.calculatePurchase', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        await this.stockDocuments.items(config, id, principal, transaction);
        this.core.assertState(document, ['DRAFT']);
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  completePurchase(principal: Principal, id: string, body: Dto.CompletePurchaseDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.completePurchase', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        allow(body, []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'COMPLETED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['CONFIRMED']);
        const purchase = await this.stockDocuments.recalculatePurchaseTotals(
          id,
          principal,
          transaction,
        );
        const net = lines.reduce(
          (total, line) =>
            total.plus(
              decimal(line.quantity)
                .mul(decimal(line.unitPrice))
                .minus(decimal(line.discountAmount)),
            ),
          decimal(0),
        );

        for (const line of lines) {
          const lineNet = decimal(line.quantity)
            .mul(decimal(line.unitPrice))
            .minus(decimal(line.discountAmount));
          const cost = net.isZero()
            ? decimal(0)
            : lineNet
                .mul(net.minus(decimal(purchase.documentDiscountAmount)))
                .div(net)
                .div(decimal(line.quantity))
                .toDecimalPlaces(4);

          await this.core.move(
            principal,
            transaction,
            text(document, 'warehouseId'),
            text(line, 'productId'),
            decimal(line.quantity),
            'PURCHASE_IN',
            config.reference,
            id,
            `purchase:${id}:${text(line, 'id')}`,
            cost,
            text(line, 'id'),
          );
        }

        await transaction.purchase.update({
          where: { id },
          data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  confirmPurchase(principal: Principal, id: string, body: Dto.ConfirmPurchaseDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.confirmPurchase', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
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
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);
        await this.core.model(model, transaction).update({
          where: { id },
          data: {
            status: 'CONFIRMED',
            ...{},
            version: { increment: 1 },
          },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  cancelPurchase(principal: Principal, id: string, body: Dto.CancelPurchaseDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.cancelPurchase', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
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

  addPurchaseItem(principal: Principal, id: string, body: Dto.AddPurchaseItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.addPurchaseItem', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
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
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  getPurchase(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, params } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model } = config;
        const id = params.id!;

        await this.core.get(model, id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  updatePurchase(principal: Principal, id: string, body: Dto.UpdatePurchaseDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.updatePurchase', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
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

        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  updatePurchaseItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.UpdatePurchaseItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.updatePurchaseItem', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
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
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  removePurchaseItem(
    principal: Principal,
    id: string,
    itemId: string,
    body: Dto.RemovePurchaseItemDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'purchases.removePurchaseItem', resource: 'Purchase', model: 'Purchase' },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const config = STOCK_DOCUMENTS['Purchase']!;
        const { model, item, parent } = config;
        const id = params.id!;
        const document = await this.core.get(model, id, principal, transaction);

        this.core.assertState(document, ['DRAFT']);
        await this.core.child(item, params.itemId!, parent, id, principal, transaction);
        await this.core.model(item, transaction).deleteMany({
          where: { id: params.itemId!, businessId: principal.businessId, [parent]: id },
        });
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }
}
