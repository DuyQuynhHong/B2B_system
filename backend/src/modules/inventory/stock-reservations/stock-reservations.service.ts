import { Injectable } from '@nestjs/common';
import { conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import { lockSalesOrder } from '../../sales/shared/order-workflow.js';
import { ReservationsQueryDto } from './stock-reservation.dto.js';
import { mapReservation } from './stock-reservation.response.js';
import { activeReserved, OrderStockService } from './order-stock.service.js';

@Injectable()
export class StockReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
    private readonly stock: OrderStockService,
  ) {}

  async list(query: ReservationsQueryDto) {
    const where = {
      sale_order_item_id: query.saleOrderItemId,
      status: query.status,
      ...(query.salesOrderId ? { sale_order_items: { sales_order_id: query.salesOrderId } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.stock_reservations.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.stock_reservations.count({ where }),
    ]);

    return paginate(rows.map(mapReservation), total, query.page, query.limit);
  }

  async get(id: string) {
    const row = await this.prisma.stock_reservations.findUnique({ where: { id } });

    if (!row) {
      throw notFound('RESERVATION_NOT_FOUND', 'Stock reservation not found');
    }

    return mapReservation(row);
  }

  release(id: string, reason: string, actorId: string) {
    return this.writes.run(async (tx) => {
      const initial = await tx.stock_reservations.findUnique({
        where: { id },
        include: { sale_order_items: true },
      });

      if (!initial) {
        throw notFound('RESERVATION_NOT_FOUND', 'Stock reservation not found');
      }

      const order = await lockSalesOrder(tx, initial.sale_order_items.sales_order_id);
      const row = await tx.stock_reservations.findUniqueOrThrow({ where: { id } });

      if (row.status !== 'ACTIVE') {
        throw conflict('RESERVATION_INVALID_STATUS', 'Only an ACTIVE reservation can be released');
      }

      const item = order.sale_order_items.find((item) => item.id === row.sale_order_item_id)!;

      if (
        activeReserved(item)
          .minus(row.quantity)
          .lt(await this.stock.queuedQuantity(tx, item.id))
      ) {
        throw conflict(
          'RESERVATION_HAS_DELIVERIES',
          'Cancel pending delivery batches before releasing their reserved stock',
        );
      }

      await this.stock.lockStock(tx, row.warehouse_id, [item.product_id]);

      return mapReservation(
        await this.stock.releaseReservation(tx, row, item.product_id, reason, actorId),
      );
    });
  }
}
