import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma, type stock_adjustment_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { documentTimestampRange } from '../../../common/document-query.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import { activeProducts } from '../../sales/shared/sales-references.js';
import { mapApprovalRequest } from '../../approvals/approval-request.mapper.js';
import { WarehouseService } from '../warehouse/warehouse.service.js';
import { OrderStockService } from '../stock-reservations/order-stock.service.js';
import {
  CreateStockAdjustmentDto,
  StockAdjustmentItemDto,
  StockAdjustmentsQueryDto,
  UpdateStockAdjustmentDto,
} from './stock-adjustment.dto.js';
import {
  adjustmentInclude,
  mapAdjustment,
  mapAdjustmentDetail,
  type AdjustmentDetail,
} from './stock-adjustment.response.js';

@Injectable()
export class StockAdjustmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
    private readonly warehouses: WarehouseService,
    private readonly stock: OrderStockService,
  ) {}

  async list(query: StockAdjustmentsQueryDto) {
    const where: Prisma.stock_adjustmentsWhereInput = {
      status: query.status,
      created_at: documentTimestampRange(query.from, query.to),
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.stock_adjustments.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.stock_adjustments.count({ where }),
    ]);

    return paginate(rows.map(mapAdjustment), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapAdjustmentDetail(await this.find(this.prisma, id));
  }

  create(dto: CreateStockAdjustmentDto, actorId: string) {
    return this.writes.run(async (tx) => {
      const warehouse = await this.warehouses.getActive(tx);
      const items = await this.snapshot(tx, warehouse.id, dto.items);

      return mapAdjustmentDetail(
        await tx.stock_adjustments.create({
          data: {
            code: 'SA-' + randomBytes(12).toString('hex').toUpperCase(),
            warehouse_id: warehouse.id,
            reason: dto.reason,
            created_by: actorId,
            stock_adjustment_items: { create: items },
          },
          include: adjustmentInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateStockAdjustmentDto) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['DRAFT']);
      await this.warehouse(tx, row.warehouse_id);
      const items = dto.items ? await this.snapshot(tx, row.warehouse_id, dto.items) : undefined;

      return mapAdjustmentDetail(
        await tx.stock_adjustments.update({
          where: { id },
          data: {
            ...(dto.reason !== undefined ? { reason: dto.reason } : {}),
            ...(items ? { stock_adjustment_items: { deleteMany: {}, create: items } } : {}),
          },
          include: adjustmentInclude,
        }),
      );
    });
  }

  submit(id: string, reason: string | undefined, actorId: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['DRAFT']);

      if (!row.stock_adjustment_items.length) {
        throw badRequest('ADJUSTMENT_ITEMS_REQUIRED', 'At least one counted product is required');
      }

      await this.warehouse(tx, row.warehouse_id);
      await activeProducts(
        tx,
        row.stock_adjustment_items.map((item) => item.product_id),
      );
      const approval = await tx.approval_requests.create({
        data: {
          type: 'STOCK_ADJUSTMENT',
          reference_id: id,
          requested_by: actorId,
          reason,
        },
      });
      const updated = await tx.stock_adjustments.update({
        where: { id },
        data: { status: 'PENDING_APPROVAL' },
        include: adjustmentInclude,
      });

      return { adjustment: mapAdjustmentDetail(updated), approval: mapApprovalRequest(approval) };
    });
  }

  post(id: string, actorId: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['APPROVED']);
      await this.warehouse(tx, row.warehouse_id);
      await activeProducts(
        tx,
        row.stock_adjustment_items.map((item) => item.product_id),
      );
      await this.stock.lockStock(
        tx,
        row.warehouse_id,
        row.stock_adjustment_items.map((item) => item.product_id),
      );
      const changes = [];

      for (const line of [...row.stock_adjustment_items].sort((a, b) =>
        a.product_id.localeCompare(b.product_id),
      )) {
        const where = {
          warehouse_id_product_id: { warehouse_id: row.warehouse_id, product_id: line.product_id },
        };
        const before = await tx.inventory.findUniqueOrThrow({ where });

        if (!before.quantity.eq(line.system_quantity)) {
          throw conflict(
            'STOCK_ADJUSTMENT_STALE',
            'Stock changed since counting; cancel this adjustment and recount before posting',
          );
        }

        if (line.actual_quantity.lt(before.reserved_quantity)) {
          throw conflict(
            'ADJUSTMENT_BELOW_RESERVED',
            'Counted stock cannot be lower than quantities reserved for other orders',
          );
        }

        const difference = line.actual_quantity.minus(before.quantity);

        if (!difference.eq(line.difference)) {
          throw conflict(
            'ADJUSTMENT_DIFFERENCE_MISMATCH',
            'Stored count difference is inconsistent',
          );
        }

        await tx.inventory.update({ where, data: { quantity: line.actual_quantity } });

        if (!difference.isZero()) {
          await tx.inventory_transactions.create({
            data: {
              warehouse_id: row.warehouse_id,
              product_id: line.product_id,
              quantity: difference.abs(),
              type: difference.gt(0) ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
              reference_type: 'STOCK_ADJUSTMENT',
              reference_id: id,
              created_by: actorId,
              note: row.reason,
            },
          });
        }

        changes.push({
          productId: line.product_id,
          beforeQuantity: before.quantity.toFixed(3),
          difference: difference.toFixed(3),
          afterQuantity: line.actual_quantity.toFixed(3),
        });
      }

      const updated = await tx.stock_adjustments.update({
        where: { id },
        data: { status: 'POSTED' },
        include: adjustmentInclude,
      });

      return { adjustment: mapAdjustmentDetail(updated), inventoryChanges: changes };
    });
  }

  cancel(id: string, reason: string, actorId: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED']);
      await tx.approval_requests.updateMany({
        where: { type: 'STOCK_ADJUSTMENT', reference_id: id, status: 'PENDING' },
        data: { status: 'CANCELLED', processed_by: actorId, processed_at: new Date(), reason },
      });

      return mapAdjustmentDetail(
        await tx.stock_adjustments.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            reason: row.reason + '\nCancellation reason: ' + reason,
          },
          include: adjustmentInclude,
        }),
      );
    });
  }

  private async snapshot(
    tx: Prisma.TransactionClient,
    warehouseId: string,
    items: StockAdjustmentItemDto[],
  ) {
    const ids = items.map((item) => item.productId.toLowerCase());

    if (!ids.length || new Set(ids).size !== ids.length) {
      throw badRequest('ADJUSTMENT_INVALID_ITEMS', 'Count 1 to 500 unique products');
    }

    await activeProducts(tx, ids);
    await this.stock.lockStock(tx, warehouseId, ids);
    const stocks = await tx.inventory.findMany({
      where: { warehouse_id: warehouseId, product_id: { in: ids } },
    });
    const byId = new Map(stocks.map((stock) => [stock.product_id, stock]));

    return items.map((item) => {
      const id = item.productId.toLowerCase();
      const system = byId.get(id)!.quantity;
      const actual = new Prisma.Decimal(item.actualQuantity);

      return {
        product_id: id,
        system_quantity: system,
        actual_quantity: actual,
        difference: actual.minus(system),
      };
    });
  }

  private async warehouse(tx: Prisma.TransactionClient, id: string) {
    if ((await this.warehouses.getActive(tx)).id !== id) {
      throw conflict(
        'ADJUSTMENT_WAREHOUSE_CHANGED',
        'The counted warehouse is no longer the active warehouse',
      );
    }
  }

  private status(row: AdjustmentDetail, allowed: stock_adjustment_status[]) {
    if (!allowed.includes(row.status)) {
      throw conflict(
        'ADJUSTMENT_INVALID_STATUS',
        'This operation is not allowed for a ' + row.status + ' adjustment',
      );
    }
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const row = await tx.stock_adjustments.findUnique({
      where: { id },
      include: adjustmentInclude,
    });

    if (!row) {
      throw notFound('STOCK_ADJUSTMENT_NOT_FOUND', 'Stock adjustment not found');
    }

    return row;
  }

  private mutate<T>(
    id: string,
    operation: (tx: Prisma.TransactionClient, row: AdjustmentDetail) => Promise<T>,
  ) {
    return this.writes.run(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stock_adjustments WHERE id = ${id}::uuid FOR UPDATE`;

      return operation(tx, await this.find(tx, id));
    });
  }
}
