import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, Transaction } from '../../retail/retail.types.js';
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
        const { locationWarehouseId, locationBranchId, statusGroup, ...filters } = query;
        const config = STOCK_DOCUMENTS.StockAdjustment!;
        const { model } = config;

        return this.core.csv(
          model,
          (await this.core.list(
            model,
            principal,
            filters,
            this.adjustmentFilters(statusGroup, locationWarehouseId, locationBranchId),
            transaction,
            true,
          )) as Row[],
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

        const { sort, locationWarehouseId, locationBranchId, statusGroup, ...filters } = query;
        const extra = this.adjustmentFilters(statusGroup, locationWarehouseId, locationBranchId);

        if (sort === 'totalDifference') {
          const page = this.core.integer(filters.page ?? 1, 1, 1000000, 'page');
          const limit = this.core.integer(filters.limit ?? 20, 1, 100, 'limit');
          const documents = await this.core.list(
            model,
            principal,
            filters,
            extra,
            transaction,
            true,
          );

          if (Array.isArray(documents)) {
            const summaries = await this.summarize(documents, principal, transaction);
            const direction = filters.direction === 'asc' ? 1 : -1;

            summaries.sort(
              (left, right) => direction * left.totalDifference.comparedTo(right.totalDifference),
            );

            return paginate(
              summaries.slice((page - 1) * limit, page * limit),
              summaries.length,
              page,
              limit,
            );
          }
        }

        const result = await this.core.list(
          model,
          principal,
          { ...filters, sort },
          extra,
          transaction,
        );

        if (Array.isArray(result)) {
          return result;
        }

        const summaries = await this.summarize(result.data, principal, transaction);

        return paginate(summaries, result.meta.total, result.meta.page, result.meta.limit);
      },
    );
  }

  listStockAdjustmentLocations(principal: Principal) {
    return this.transactions.run(
      principal,
      {},
      { write: false, feature: 'INVENTORY' },
      async ({ principal }, transaction) => {
        const eligibleAdjustment: Prisma.StockAdjustmentWhereInput = {
          ...this.core.scope('StockAdjustment', principal),
          status: { in: ['DRAFT', 'CONFIRMED', 'POSTED'] },
        };
        const [warehouses, branches] = await Promise.all([
          transaction.warehouse.findMany({
            where: {
              stockAdjustments: { some: { ...eligibleAdjustment, adjustmentBranchId: null } },
            },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
            select: { id: true, name: true },
          }),
          transaction.branch.findMany({
            where: { stockAdjustments: { some: eligibleAdjustment } },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
            select: { id: true, name: true },
          }),
        ]);

        return [
          ...warehouses.map((warehouse) => ({ ...warehouse, type: 'warehouse' as const })),
          ...branches.map((branch) => ({ ...branch, type: 'branch' as const })),
        ];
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

        if (typeof input.reason === 'string' && !input.reason.trim()) {
          delete input.reason;
        }

        const data = validate(model, input, config.fields, config.required);

        data.reason ??= '';
        data.code ??= `${config.reference}_${randomUUID().slice(0, 8).toUpperCase()}`;

        if (discount !== undefined) {
          invalid('discountAmount is only valid for purchases');
        }

        await this.stockDocuments.locations(model, data, principal, transaction);
        await this.validateSelectedBranch(data, principal, transaction);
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
        await this.incrementVersion(transaction, id);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  postStockAdjustment(
    principal: Principal,
    id: string,
    body: Dto.PostStockAdjustmentDto | Dto.ApproveStockAdjustmentDto,
    approve = false,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: approve
            ? 'stock-adjustments.approveStockAdjustment'
            : 'stock-adjustments.postStockAdjustment',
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

        allow(body, approve ? ['version'] : []);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'POSTED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, approve ? ['DRAFT', 'CONFIRMED'] : ['CONFIRMED']);

        if (approve && body.version !== document.version) {
          throw conflict('STALE_DOCUMENT', 'Phiếu đã thay đổi. Hãy mở lại phiếu trước khi duyệt.');
        }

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
              'Tồn kho đã thay đổi. Hãy kiểm tra và lưu lại số kiểm kê trước khi duyệt.',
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

        const postedAt = new Date();

        await transaction.stockAdjustment.update({
          where: { id },
          data: {
            status: 'POSTED',
            postedAt,
            ...(document.status === 'DRAFT' ? { confirmedAt: postedAt } : {}),
            version: { increment: 1 },
          },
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
        const id = params.id!;
        const document: Row & { items: Row[] } = await this.stockDocuments.detail(
          config,
          id,
          principal,
          transaction,
        );
        const branchId =
          typeof document.adjustmentBranchId === 'string' ? document.adjustmentBranchId : null;
        const [creator, approval, products, location] = await Promise.all([
          transaction.user.findFirst({
            where: { id: text(document, 'createdBy'), businessId: principal.businessId },
            select: { fullName: true, phone: true, username: true },
          }),
          document.confirmedAt
            ? transaction.auditLog.findFirst({
                where: {
                  businessId: principal.businessId,
                  resourceId: id,
                  action: {
                    in: [
                      'stock-adjustments.confirmStockAdjustment',
                      'stock-adjustments.approveStockAdjustment',
                    ],
                  },
                },
                orderBy: { createdAt: 'asc' },
                select: { actor: { select: { fullName: true, username: true } } },
              })
            : null,
          transaction.product.findMany({
            where: {
              businessId: principal.businessId,
              id: { in: document.items.map((item) => text(item, 'productId')) },
            },
            select: { id: true, name: true, sku: true, imageUrl: true },
          }),
          branchId
            ? transaction.branch.findFirst({
                where: { id: branchId, businessId: principal.businessId },
                select: { name: true },
              })
            : transaction.warehouse.findFirst({
                where: { id: text(document, 'warehouseId'), businessId: principal.businessId },
                select: { name: true },
              }),
        ]);
        const productsById = new Map(products.map((product) => [product.id, product]));

        return {
          ...document,
          locationType: branchId ? 'branch' : 'warehouse',
          locationName: location?.name ?? null,
          creator,
          approver: approval?.actor ?? null,
          items: document.items.map((item) => ({
            ...item,
            product: productsById.get(text(item, 'productId')) ?? null,
          })),
        };
      },
    );
  }

  private adjustmentFilters(statusGroup: unknown, warehouseId: unknown, branchId: unknown) {
    if (warehouseId && branchId) {
      invalid('Choose a warehouse or a branch for the location filter');
    }

    return {
      ...(statusGroup === 'PENDING' ? { status: { in: ['DRAFT', 'CONFIRMED'] } } : {}),
      ...(warehouseId ? { warehouseId, adjustmentBranchId: null } : {}),
      ...(branchId ? { adjustmentBranchId: branchId } : {}),
    };
  }

  private async validateSelectedBranch(
    document: Row,
    principal: Principal,
    transaction: Transaction,
  ) {
    if (!document.adjustmentBranchId) {
      return;
    }

    const branch = await this.core.reference(
      'Branch',
      document.adjustmentBranchId,
      principal,
      transaction,
    );
    const warehouse = await this.core.get(
      'Warehouse',
      text(document, 'warehouseId'),
      principal,
      transaction,
    );

    if (warehouse.branchId !== branch.id) {
      invalid('Kho ghi nhận tồn phải thuộc chi nhánh đã chọn.');
    }
  }

  private async summarize(documents: Row[], principal: Principal, transaction: Transaction) {
    if (!documents.length) {
      return [];
    }

    const branchIds = documents.flatMap((document) =>
      typeof document.adjustmentBranchId === 'string' ? [document.adjustmentBranchId] : [],
    );
    const [items, warehouses, branches] = await Promise.all([
      transaction.stockAdjustmentItem.groupBy({
        by: ['adjustmentId'],
        where: {
          businessId: principal.businessId,
          adjustmentId: { in: documents.map((document) => text(document, 'id')) },
        },
        _count: { _all: true },
        _sum: { difference: true },
      }),
      transaction.warehouse.findMany({
        where: {
          businessId: principal.businessId,
          id: { in: [...new Set(documents.map((document) => text(document, 'warehouseId')))] },
        },
        select: { id: true, name: true, branchId: true, branches: { select: { name: true } } },
      }),
      transaction.branch.findMany({
        where: { businessId: principal.businessId, id: { in: [...new Set(branchIds)] } },
        select: { id: true, name: true },
      }),
    ]);
    const itemsById = new Map(items.map((item) => [item.adjustmentId, item]));
    const warehousesById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
    const branchesById = new Map(branches.map((branch) => [branch.id, branch.name]));

    return documents.map((document) => {
      const item = itemsById.get(text(document, 'id'));
      const warehouse = warehousesById.get(text(document, 'warehouseId'));
      const branchId =
        typeof document.adjustmentBranchId === 'string' ? document.adjustmentBranchId : null;

      return {
        ...document,
        itemCount: item?._count._all ?? 0,
        totalDifference: item?._sum.difference ?? decimal(0),
        warehouseName: warehouse?.name ?? null,
        branchId: warehouse?.branchId ?? null,
        branchName: warehouse?.branches?.name ?? null,
        locationType: branchId ? 'branch' : 'warehouse',
        locationName: (branchId ? branchesById.get(branchId) : warehouse?.name) ?? null,
      };
    });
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
          config.fields.filter((field) => field !== 'code' && field !== 'adjustmentBranchId'),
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

        if (locationChanged) {
          await this.validateSelectedBranch(combined, principal, transaction);
        }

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
        await this.incrementVersion(transaction, id);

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
        await this.incrementVersion(transaction, id);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  private incrementVersion(transaction: Transaction, id: string) {
    return transaction.stockAdjustment.update({
      where: { id },
      data: { version: { increment: 1 } },
    });
  }
}
