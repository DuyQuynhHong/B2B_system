import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { PaginatedResult, type PageMeta } from '../../../common/paginated-result.js';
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
        const result = (await this.core.list(model, principal, query, {}, transaction)) as {
          data: Row[];
          meta: PageMeta;
        };
        const purchaseIds = result.data.map((purchase) => text(purchase, 'id'));
        const counts = purchaseIds.length
          ? await transaction.purchaseItem.groupBy({
              by: ['purchaseId'],
              where: { businessId: principal.businessId, purchaseId: { in: purchaseIds } },
              _count: { id: true },
            })
          : [];
        const countByPurchase = new Map(counts.map((entry) => [entry.purchaseId, entry._count.id]));
        const creatorIds = [...new Set(result.data.map((purchase) => text(purchase, 'createdBy')))];
        const creators = await transaction.user.findMany({
          where: { businessId: principal.businessId, id: { in: creatorIds } },
          select: { id: true, fullName: true, phone: true, username: true },
        });
        const creatorById = new Map(creators.map((creator) => [creator.id, creator]));

        return new PaginatedResult(
          result.data.map((purchase) => {
            const creator = creatorById.get(text(purchase, 'createdBy'));

            return {
              ...purchase,
              itemCount: countByPurchase.get(text(purchase, 'id')) ?? 0,
              createdByName: creator?.fullName ?? null,
              createdByPhone: creator?.phone ?? null,
              createdByUsername: creator?.username ?? null,
            };
          }),
          result.meta,
        );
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

        allow(body, ['items']);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (!Array.isArray(body.items) || body.items.length !== lines.length) {
          invalid('Cần nhập số lượng thực nhận cho từng mặt hàng trong phiếu.');
        }

        const quantityByItem = new Map(
          (body.items as Dto.ReceivePurchaseDto['items']).map((item) => [
            item.itemId,
            item.quantity,
          ]),
        );
        const receiptLines = lines.map((line) => {
          const received = quantityByItem.get(text(line, 'id'));

          if (received === undefined) {
            invalid('Các mặt hàng thực nhận phải khớp với phiếu nhập.');
          }

          return { line, quantity: decimal(received) };
        });

        if (document.status === 'COMPLETED') {
          const sameReceipt = receiptLines.every(({ line, quantity }) =>
            quantity.eq(decimal(line.receivedQuantity ?? line.quantity)),
          );

          if (!sameReceipt) {
            throw conflict('PURCHASE_ALREADY_RECEIVED', 'Phiếu nhập đã chốt số lượng thực nhận.');
          }

          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['IN_TRANSIT']);

        for (const { line, quantity } of receiptLines) {
          if (!quantity.isInteger() || quantity.lte(0)) {
            invalid('Số lượng thực nhận phải là số nguyên lớn hơn 0.');
          }

          if (quantity.gt(decimal(line.quantity))) {
            invalid('Số lượng thực nhận không được vượt số lượng đặt.');
          }

          await transaction.purchaseItem.update({
            where: { id: text(line, 'id') },
            data: { receivedQuantity: quantity },
          });
        }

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
        const receivedNet = receiptLines.reduce((total, { line, quantity: receivedQuantity }) => {
          const share = receivedQuantity.div(decimal(line.quantity));

          return total.plus(
            receivedQuantity
              .mul(decimal(line.unitPrice))
              .minus(decimal(line.discountAmount).mul(share)),
          );
        }, decimal(0));
        const receivedTax = receiptLines.reduce((total, { line, quantity: receivedQuantity }) => {
          return total.plus(
            decimal(line.taxAmount).mul(receivedQuantity).div(decimal(line.quantity)),
          );
        }, decimal(0));
        const receivedDocumentDiscount = receivedNet.isZero()
          ? decimal(0)
          : decimal(purchase.documentDiscountAmount).mul(receivedNet).div(net);
        const adjustedReceivedTax = net.isZero()
          ? decimal(0)
          : receivedTax
              .mul(net.minus(decimal(purchase.documentDiscountAmount)))
              .div(net)
              .toDecimalPlaces(4);
        const receivedAmount = receivedNet.isZero()
          ? decimal(0)
          : receivedNet
              .minus(receivedDocumentDiscount)
              .plus(adjustedReceivedTax)
              .toDecimalPlaces(4);

        for (const { line, quantity } of receiptLines) {
          const lineDiscount = decimal(line.discountAmount)
            .mul(quantity)
            .div(decimal(line.quantity));
          const lineNet = quantity.mul(decimal(line.unitPrice)).minus(lineDiscount);
          const cost = net.isZero()
            ? decimal(0)
            : lineNet
                .mul(net.minus(decimal(purchase.documentDiscountAmount)))
                .div(net)
                .div(quantity)
                .toDecimalPlaces(4);

          await this.core.move(
            principal,
            transaction,
            text(document, 'warehouseId'),
            text(line, 'productId'),
            quantity,
            'PURCHASE_IN',
            config.reference,
            id,
            `purchase:${id}:${text(line, 'id')}`,
            cost,
            text(line, 'id'),
          );
        }

        if (receivedAmount.gt(0)) {
          const previousEntries = await transaction.supplierLedgerEntry.aggregate({
            where: {
              businessId: principal.businessId,
              supplierId: text(document, 'supplierId'),
            },
            _sum: { amount: true },
          });
          const balance = decimal(previousEntries._sum.amount ?? 0).plus(receivedAmount);

          await transaction.supplierLedgerEntry.create({
            data: {
              businessId: principal.businessId,
              supplierId: text(document, 'supplierId'),
              createdBy: principal.userId,
              type: 'PURCHASE',
              amount: receivedAmount,
              balanceAfter: balance,
              referenceType: 'PURCHASE',
              referenceId: id,
              idempotencyKey: `purchase:${id}`,
              note: `Nhận hàng phiếu ${text(document, 'code')}`,
            },
          });
        }

        await transaction.purchase.update({
          where: { id },
          data: {
            status: 'COMPLETED',
            receivedAmount,
            completedAt: new Date(),
            version: { increment: 1 },
          },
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

        if (document.status === 'IN_TRANSIT') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT']);
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);
        await this.core.model(model, transaction).update({
          where: { id },
          data: {
            status: 'IN_TRANSIT',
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

        if (document.status === 'CANCELLED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT', 'IN_TRANSIT']);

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
        const id = params.id!;
        const purchase: Row = await this.stockDocuments.detail(config, id, principal, transaction);
        const items = purchase.items as Row[];
        const products = await transaction.product.findMany({
          where: {
            businessId: principal.businessId,
            id: { in: items.map((item) => text(item, 'productId')) },
          },
          select: {
            id: true,
            name: true,
            code: true,
            sku: true,
            imageUrl: true,
            sellingPrice: true,
          },
        });
        const productsById = new Map(products.map((product) => [product.id, product]));
        const creator = await transaction.user.findFirst({
          where: { businessId: principal.businessId, id: text(purchase, 'createdBy') },
          select: { fullName: true, username: true, phone: true },
        });
        const events = await transaction.auditLog.findMany({
          where: {
            businessId: principal.businessId,
            resource: 'Purchase',
            resourceId: id,
            action: { in: ['purchases.confirmPurchase', 'purchases.completePurchase'] },
          },
          orderBy: { createdAt: 'desc' },
          select: { action: true, createdAt: true, actor: { select: { fullName: true } } },
        });
        const confirmed = events.find(({ action }) => action === 'purchases.confirmPurchase');
        const received = events.find(({ action }) => action === 'purchases.completePurchase');

        return {
          ...purchase,
          items: items.map((item) => ({
            ...item,
            product: productsById.get(text(item, 'productId')) ?? null,
          })),
          createdByName: creator?.fullName ?? null,
          createdByUsername: creator?.username ?? null,
          createdByPhone: creator?.phone ?? null,
          confirmedAt: confirmed?.createdAt ?? null,
          confirmedByName: confirmed?.actor.fullName ?? null,
          receivedAt: received?.createdAt ?? purchase.completedAt ?? null,
          receivedByName: received?.actor.fullName ?? null,
        };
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
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (lines.length <= 1) {
          throw conflict('MINIMUM_ITEMS', 'Purchase must contain at least one item');
        }

        await this.core.model(item, transaction).deleteMany({
          where: { id: params.itemId!, businessId: principal.businessId, [parent]: id },
        });
        await this.stockDocuments.recalculatePurchaseTotals(id, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }
}
