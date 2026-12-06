import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { paginate, PaginatedResult } from '../../../common/paginated-result.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row, Transaction } from '../../retail/retail.types.js';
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

  private canManageLocation(principal: Principal, id: unknown, branchId: unknown) {
    const location = assignedLocation(principal);

    if (location) {
      return location.kind === 'warehouses' ? location.id === id : location.id === branchId;
    }

    return (
      !principal.branchId ||
      principal.branchId === branchId ||
      (!branchId && principal.warehouseId === id)
    );
  }

  locations(principal: Principal) {
    return this.transactions.run(
      principal,
      {},
      { write: false, feature: 'INVENTORY' },
      async (_, transaction) => {
        const locations = await transaction.warehouse.findMany({
          where: { businessId: principal.businessId },
          select: { id: true, branchId: true, name: true, status: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });

        return locations.map(({ branchId, ...location }) => ({
          ...location,
          branchId,
          type: branchId ? 'branch' : 'warehouse',
          canSend:
            location.status === 'ACTIVE' &&
            this.canManageLocation(principal, location.id, branchId),
        }));
      },
    );
  }

  sourceStock(principal: Principal, query: Queries.TransferSourceStockQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (_, transaction) => {
        const { warehouseId, targetWarehouseId, page = 1, limit = 20, keyword } = query;

        if (targetWarehouseId) {
          if (!principal.permissions.includes('stock-transfers.write')) {
            throw forbidden('FORBIDDEN', 'Bạn chưa có quyền lập yêu cầu nhận hàng.');
          }

          await this.stockDocuments.locations(
            'StockTransfer',
            { sourceWarehouseId: warehouseId, targetWarehouseId },
            principal,
            transaction,
            true,
          );
        } else {
          await this.core.reference('Warehouse', warehouseId, principal, transaction);
        }

        const includePrices = !targetWarehouseId;
        const match = { contains: keyword, mode: 'insensitive' as const };
        const where = {
          businessId: principal.businessId,
          warehouseId,
          productId: query.productId,
          quantity: { gt: transaction.inventory.fields.reservedQuantity },
          products: {
            status: 'ACTIVE' as const,
            ...(keyword ? { OR: [{ name: match }, { code: match }, { sku: match }] } : {}),
          },
        };
        const rows = await transaction.inventory.findMany({
          where,
          orderBy: [{ products: { name: 'asc' } }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            quantity: true,
            reservedQuantity: true,
            averageCost: includePrices,
            products: {
              select: {
                id: true,
                name: true,
                code: true,
                sku: true,
                imageUrl: true,
                sellingPrice: includePrices,
              },
            },
          },
        });

        return paginate(
          rows.map((row) => ({
            ...row.products,
            availableQuantity: row.quantity.minus(row.reservedQuantity),
            ...(includePrices ? { averageCost: row.averageCost } : {}),
          })),
          await transaction.inventory.count({ where }),
          page,
          limit,
        );
      },
    );
  }

  private listFilter(query: Input) {
    const { sourceWarehouseId, targetWarehouseId, keyword, kind, ...filters } = query;
    const match = { contains: keyword, mode: 'insensitive' };

    return {
      filters,
      where: {
        sourceWarehouseId,
        targetWarehouseId,
        kind: kind === 'ISSUE' ? { in: ['OUTBOUND', 'INBOUND'] } : kind,
        ...(keyword
          ? {
              OR: [
                { code: match },
                {
                  warehousesStockTransfersBusinessIdSourceWarehouseIdTowarehouses: { name: match },
                },
                {
                  warehousesStockTransfersBusinessIdTargetWarehouseIdTowarehouses: { name: match },
                },
              ],
            }
          : {}),
      },
    };
  }

  private async summarize(rows: Row[], principal: Principal, transaction: Transaction) {
    if (!rows.length) {
      return [];
    }

    const businessId = principal.businessId;
    const [locations, creators, quantities] = await Promise.all([
      transaction.warehouse.findMany({
        where: {
          businessId,
          id: {
            in: rows.flatMap((row) => [
              text(row, 'sourceWarehouseId'),
              text(row, 'targetWarehouseId'),
            ]),
          },
        },
        select: { id: true, name: true, branchId: true },
      }),
      transaction.user.findMany({
        where: { businessId, id: { in: rows.map((row) => text(row, 'createdBy')) } },
        select: { id: true, fullName: true, phone: true },
      }),
      transaction.stockTransferItem.groupBy({
        by: ['transferId'],
        where: { businessId, transferId: { in: rows.map((row) => text(row, 'id')) } },
        _sum: { quantity: true },
        _count: { _all: true },
      }),
    ]);
    const locationsById = new Map(
      locations.map(({ branchId, ...row }) => [
        row.id,
        { ...row, branchId, type: branchId ? 'branch' : 'warehouse' },
      ]),
    );
    const creatorsById = new Map(creators.map((row) => [row.id, row]));
    const quantitiesById = new Map(quantities.map((row) => [row.transferId, row]));
    const canManage = (id: unknown) =>
      this.canManageLocation(principal, id, locationsById.get(String(id))?.branchId);

    return rows.map((row) => {
      const totals = quantitiesById.get(text(row, 'id'));

      return {
        ...row,
        source: locationsById.get(text(row, 'sourceWarehouseId')),
        target: locationsById.get(text(row, 'targetWarehouseId')),
        creator: creatorsById.get(text(row, 'createdBy')),
        canManageSource: canManage(row.sourceWarehouseId),
        canManageTarget: canManage(row.targetWarehouseId),
        itemCount: totals?._count._all ?? 0,
        totalQuantity: totals?._sum.quantity ?? decimal(0),
      };
    });
  }

  exportStockTransfers(principal: Principal, query: Queries.StockTransferQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const { model } = config;

        const { filters, where } = this.listFilter(query);

        return this.core.csv(
          model,
          (await this.core.list(model, principal, filters, where, transaction, true)) as Row[],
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

        const { filters, where } = this.listFilter(query);

        if (filters.sort === 'totalQuantity') {
          const rows = (await this.core.list(
            model,
            principal,
            { ...filters, sort: 'createdAt' },
            where,
            transaction,
            true,
          )) as Row[];
          const summaries = await this.summarize(rows, principal, transaction);
          const sign = filters.direction === 'asc' ? 1 : -1;
          const page = Number(filters.page ?? 1);
          const limit = Number(filters.limit ?? 20);

          summaries.sort((left, right) => sign * left.totalQuantity.cmp(right.totalQuantity));

          return paginate(
            summaries.slice((page - 1) * limit, page * limit),
            summaries.length,
            page,
            limit,
          );
        }

        const result = (await this.core.list(
          model,
          principal,
          filters,
          where,
          transaction,
        )) as PaginatedResult<Row>;

        return new PaginatedResult(
          await this.summarize(result.data, principal, transaction),
          result.meta,
        );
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
        const kind = input.kind === 'INBOUND' ? 'INBOUND' : 'OUTBOUND';

        delete input.kind;
        delete input.items;
        delete input.discountAmount;
        const data = validate(model, input, config.fields, config.required);

        data.code ??= `${config.reference}_${randomUUID().slice(0, 8).toUpperCase()}`;
        data['transferDate'] ??= new Date();

        if (discount !== undefined) {
          invalid('discountAmount is only valid for purchases');
        }

        await this.stockDocuments.locations(
          model,
          data,
          principal,
          transaction,
          kind === 'INBOUND',
        );
        const document = await this.core.model(model, transaction).create({
          data: { ...data, kind, businessId: principal.businessId, createdBy: principal.userId },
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
        await this.core.reference(
          'Warehouse',
          document.targetWarehouseId,
          principal,
          transaction,
          document.status === 'IN_TRANSIT',
        );
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'RECEIVED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['IN_TRANSIT']);
        await this.receiveItems(document, lines, principal, transaction);

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }

  private async receiveItems(
    document: Row,
    lines: Row[],
    principal: Principal,
    transaction: Transaction,
  ) {
    const id = text(document, 'id');
    const config = STOCK_DOCUMENTS.StockTransfer!;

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
  }

  openStockTransfer(principal: Principal, id: string, body: Dto.OpenStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.openStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        allow(context.body, []);
        const document = await this.core.get('StockTransfer', id, principal, transaction);

        await this.core.reference('Warehouse', document.sourceWarehouseId, principal, transaction);

        if (document.status !== 'PREPARING') {
          this.core.assertState(document, ['DRAFT']);
          await transaction.stockTransfer.update({
            where: { id },
            data: { status: 'PREPARING', version: { increment: 1 } },
          });
        }

        return this.stockDocuments.detail(
          STOCK_DOCUMENTS.StockTransfer!,
          id,
          principal,
          transaction,
        );
      },
    );
  }

  returnStockTransfer(principal: Principal, id: string, body: Dto.ReturnStockTransferDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: {
          action: 'stock-transfers.returnStockTransfer',
          resource: 'StockTransfer',
          model: 'StockTransfer',
        },
      },
      async (context, transaction) => {
        const config = STOCK_DOCUMENTS.StockTransfer!;
        const document = await this.core.get('StockTransfer', id, principal, transaction);
        const sourceWarehouseId = text(document, 'targetWarehouseId');
        const targetWarehouseId = text(document, 'sourceWarehouseId');
        const note = text(context.body, 'note').trim();

        if (!note) {
          invalid('Nhập lý do trả hàng.');
        }

        await this.core.reference('Warehouse', sourceWarehouseId, principal, transaction);
        const existing = await transaction.stockTransfer.findFirst({
          where: { businessId: principal.businessId, returnOfId: id },
        });

        if (existing) {
          return this.stockDocuments.detail(config, existing.id, principal, transaction);
        }

        this.core.assertState(document, ['IN_TRANSIT', 'RECEIVED']);
        await this.core.referenceTransferTarget(targetWarehouseId, principal, transaction);
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Phiếu chuyển cần có ít nhất một mặt hàng.');
        }

        if (document.status === 'IN_TRANSIT') {
          await this.receiveItems(document, lines, principal, transaction);
        }

        const now = new Date();
        const returned = await transaction.stockTransfer.create({
          data: {
            businessId: principal.businessId,
            createdBy: principal.userId,
            sourceWarehouseId,
            targetWarehouseId,
            kind: 'RETURN',
            returnOfId: id,
            code: 'RETURN_' + randomUUID().slice(0, 8).toUpperCase(),
            transferDate: now,
            status: 'IN_TRANSIT',
            sentAt: now,
            note,
          },
        });

        for (const line of lines) {
          const productId = text(line, 'productId');
          const quantity = decimal(line.quantity);
          const unitCost = decimal(line.unitCost);
          const inventory = await this.core.stock(
            principal,
            sourceWarehouseId,
            productId,
            transaction,
          );

          if (inventory.quantity.minus(inventory.reservedQuantity).lt(quantity)) {
            throw conflict('INSUFFICIENT_STOCK', 'Tồn khả dụng tại nơi trả không đủ.');
          }

          const detail = await transaction.stockTransferItem.create({
            data: {
              businessId: principal.businessId,
              transferId: returned.id,
              productId,
              quantity,
              unitCost,
              note: typeof line.note === 'string' ? line.note : null,
            },
          });

          await this.core.move(
            principal,
            transaction,
            sourceWarehouseId,
            productId,
            quantity.negated(),
            'TRANSFER_OUT',
            config.reference,
            returned.id,
            'transfer-out:' + returned.id + ':' + detail.id,
            unitCost,
            detail.id,
          );
        }

        return this.stockDocuments.detail(config, returned.id, principal, transaction);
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

        await this.core.get(
          'Warehouse',
          text(document, 'sourceWarehouseId'),
          principal,
          transaction,
        );

        if (document.status === 'CANCELLED') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['DRAFT', 'PREPARING', 'CONFIRMED', 'IN_TRANSIT']);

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

        this.core.assertState(document, ['DRAFT', 'PREPARING']);
        await this.core.get(
          'Warehouse',
          text(document, 'sourceWarehouseId'),
          principal,
          transaction,
        );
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

        this.core.assertState(document, ['DRAFT', 'PREPARING', 'CONFIRMED']);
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
        await this.core.reference(
          'Warehouse',
          document.sourceWarehouseId,
          principal,
          transaction,
          document.status === 'CONFIRMED',
        );
        const lines = await this.stockDocuments.items(config, id, principal, transaction);

        if (!lines.length) {
          throw conflict('EMPTY_DOCUMENT', 'Document must contain at least one item');
        }

        if (document.status === 'IN_TRANSIT') {
          return this.stockDocuments.detail(config, id, principal, transaction);
        }

        this.core.assertState(document, ['CONFIRMED']);
        await this.core.referenceTransferTarget(document.targetWarehouseId, principal, transaction);

        for (const line of lines) {
          const inventory = await this.core.stock(
            principal,
            text(document, 'sourceWarehouseId'),
            text(line, 'productId'),
            transaction,
          );

          if (inventory.quantity.minus(inventory.reservedQuantity).lt(decimal(line.quantity))) {
            throw conflict('INSUFFICIENT_STOCK', 'Số lượng chuyển vượt tồn khả dụng tại nơi gửi.');
          }

          const unitCost =
            line.requestedUnitCost == null
              ? inventory.averageCost
              : decimal(line.requestedUnitCost);

          await transaction.stockTransferItem.update({
            where: { id: text(line, 'id') },
            data: { unitCost },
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
            unitCost,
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
        const id = params.id!;

        const document = await this.stockDocuments.detail(config, id, principal, transaction);
        const [summary] = await this.summarize([document], principal, transaction);
        const productIds = document.items.map((item) => text(item, 'productId'));
        const [products, returned, events, stock] = await Promise.all([
          transaction.product.findMany({
            where: {
              businessId: principal.businessId,
              id: { in: productIds },
            },
            select: {
              id: true,
              name: true,
              sku: true,
              code: true,
              imageUrl: true,
              sellingPrice: true,
            },
          }),
          transaction.stockTransfer.findFirst({
            where: { businessId: principal.businessId, returnOfId: id },
            select: { id: true, code: true },
          }),
          transaction.auditLog.findMany({
            where: {
              businessId: principal.businessId,
              resourceId: id,
              action: {
                in: [
                  'stock-transfers.sendStockTransfer',
                  'stock-transfers.receiveStockTransfer',
                  'stock-transfers.cancelStockTransfer',
                  'stock-transfers.returnStockTransfer',
                ],
              },
            },
            select: { action: true, actor: { select: { fullName: true, username: true } } },
            orderBy: { createdAt: 'asc' },
          }),
          summary?.canManageSource && text(document, 'status') === 'PREPARING'
            ? transaction.inventory.findMany({
                where: {
                  businessId: principal.businessId,
                  warehouseId: text(document, 'sourceWarehouseId'),
                  productId: { in: productIds },
                },
                select: { productId: true, quantity: true, reservedQuantity: true },
              })
            : [],
        ]);
        const byId = new Map(products.map((product) => [product.id, product]));
        const availableById = new Map(
          stock.map((row) => [row.productId, row.quantity.minus(row.reservedQuantity)]),
        );

        return {
          ...summary,
          returned,
          events,
          items: document.items.map((item) => ({
            ...item,
            product: byId.get(text(item, 'productId')),
            availableQuantity: availableById.get(text(item, 'productId')),
          })),
        };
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

        this.core.assertState(document, body.finalize ? ['PREPARING'] : ['DRAFT', 'PREPARING']);
        await this.core.get(
          'Warehouse',
          text(document, 'sourceWarehouseId'),
          principal,
          transaction,
        );
        const input = { ...body };
        const rawItems = input.items;
        const discount = input.discountAmount;

        delete input.items;
        delete input.discountAmount;
        delete input.version;
        delete input.finalize;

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

        if (body.finalize && !(Array.isArray(rawItems) ? rawItems.length : existingItems.length)) {
          throw conflict('EMPTY_DOCUMENT', 'Phiếu chuyển cần có ít nhất một mặt hàng.');
        }

        await this.core.model(model, transaction).update({
          where: { id },
          data: {
            ...data,
            ...(body.finalize ? { status: 'CONFIRMED' } : {}),
            version: { increment: 1 },
          },
        });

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

        const detail = await this.stockDocuments.detail(config, id, principal, transaction);

        if (
          body.finalize &&
          document.kind === 'INBOUND' &&
          detail.items.some((line) => line.requestedUnitCost == null)
        ) {
          invalid('Cần nhập giá chuyển cho từng mặt hàng trước khi chốt phiếu nhận hàng.');
        }

        return detail;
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

        this.core.assertState(document, ['DRAFT', 'PREPARING']);
        await this.core.get(
          'Warehouse',
          text(document, 'sourceWarehouseId'),
          principal,
          transaction,
        );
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

        this.core.assertState(document, ['DRAFT', 'PREPARING']);
        await this.core.get(
          'Warehouse',
          text(document, 'sourceWarehouseId'),
          principal,
          transaction,
        );
        await this.core.child(item, params.itemId!, parent, id, principal, transaction);
        await this.core.model(item, transaction).deleteMany({
          where: { id: params.itemId!, businessId: principal.businessId, [parent]: id },
        });

        return this.stockDocuments.detail(config, id, principal, transaction);
      },
    );
  }
}
