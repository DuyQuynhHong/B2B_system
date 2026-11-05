import { Injectable } from '@nestjs/common';
import { Prisma, type stock_reservations } from '../../../../generated/prisma/client.js';
import { conflict } from '../../../common/http-errors.js';
import type { SalesOrderDetail } from '../../sales/sales-orders/sales-order.response.js';
import type { ReservationStrategy } from '../../sales/sales-orders/sales-order.dto.js';
import type { SalesTx } from '../../sales/shared/sales-references.js';
import { WarehouseService } from '../warehouse/warehouse.service.js';

const zero = () => new Prisma.Decimal(0);

export const activeReserved = (item: SalesOrderDetail['sale_order_items'][number]) =>
  item.stock_reservations.reduce((sum, row) => sum.plus(row.quantity), zero());

@Injectable()
export class OrderStockService {
  constructor(private readonly warehouses: WarehouseService) {}

  // Callers hold the parent sales order lock before changing reservations or stock.
  async lockStock(tx: SalesTx, warehouseId: string, productIds: string[]) {
    for (const productId of [...new Set(productIds)].sort()) {
      await tx.inventory.upsert({
        where: { warehouse_id_product_id: { warehouse_id: warehouseId, product_id: productId } },
        create: { warehouse_id: warehouseId, product_id: productId },
        update: {},
      });
      await tx.$queryRaw`SELECT id FROM inventory WHERE warehouse_id = ${warehouseId}::uuid AND product_id = ${productId}::uuid FOR UPDATE`;
    }
  }

  async check(tx: SalesTx, order: SalesOrderDetail, warehouseId?: string) {
    const warehouse = warehouseId ? { id: warehouseId } : await this.warehouses.getDefault(tx);

    if (
      order.sale_order_items.some((item) =>
        item.stock_reservations.some((row) => row.warehouse_id !== warehouse.id),
      )
    ) {
      throw conflict(
        'RESERVATION_WAREHOUSE_CHANGED',
        'Active reservations belong to a different warehouse',
      );
    }

    const stocks = await tx.inventory.findMany({
      where: {
        warehouse_id: warehouse.id,
        product_id: { in: order.sale_order_items.map((item) => item.product_id) },
      },
    });
    const byId = new Map(stocks.map((row) => [row.product_id, row]));
    const items = order.sale_order_items.map((item) => {
      const row = byId.get(item.product_id);
      const reserved = activeReserved(item);
      const available = row ? row.quantity.minus(row.reserved_quantity) : zero();
      const needed = Prisma.Decimal.max(
        0,
        item.quantity.minus(item.delivered_quantity).minus(reserved),
      );
      const canReserve = Prisma.Decimal.max(0, Prisma.Decimal.min(available, needed));

      return {
        saleOrderItemId: item.id,
        productId: item.product_id,
        orderedQuantity: item.quantity.toFixed(3),
        alreadyReservedQuantity: reserved.toFixed(3),
        availableQuantity: available.toFixed(3),
        canReserveQuantity: canReserve.toFixed(3),
        shortageQuantity: needed.minus(canReserve).toFixed(3),
      };
    });

    return {
      salesOrderId: order.id,
      canFullyReserve: items.every((item) => item.shortageQuantity === '0.000'),
      items,
    };
  }

  async allocate(
    tx: SalesTx,
    order: SalesOrderDetail,
    strategy: ReservationStrategy,
    actorId: string,
  ) {
    const warehouse = await this.warehouses.getActive(tx);

    await this.lockStock(
      tx,
      warehouse.id,
      order.sale_order_items.map((item) => item.product_id),
    );
    const plan = await this.check(tx, order, warehouse.id);

    if (strategy === 'FULL_ONLY' && !plan.canFullyReserve) {
      throw conflict(
        'INSUFFICIENT_STOCK',
        'The order cannot be fully reserved with current available stock',
      );
    }

    const reservations: stock_reservations[] = [];

    for (const item of plan.items) {
      const quantity = new Prisma.Decimal(item.canReserveQuantity);

      if (quantity.isZero()) {
        continue;
      }

      const reservation = await tx.stock_reservations.create({
        data: { warehouse_id: warehouse.id, sale_order_item_id: item.saleOrderItemId, quantity },
      });

      await tx.inventory.update({
        where: {
          warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: item.productId },
        },
        data: { reserved_quantity: { increment: quantity } },
      });
      await tx.inventory_transactions.create({
        data: {
          warehouse_id: warehouse.id,
          product_id: item.productId,
          type: 'RESERVATION',
          quantity,
          reference_type: 'STOCK_RESERVATION',
          reference_id: reservation.id,
          created_by: actorId,
        },
      });
      reservations.push(reservation);
    }

    return {
      reservations,
      shortages: plan.items
        .filter((item) => item.shortageQuantity !== '0.000')
        .map(({ saleOrderItemId, productId, shortageQuantity }) => ({
          saleOrderItemId,
          productId,
          shortageQuantity,
        })),
    };
  }

  async queuedQuantity(tx: SalesTx, itemId: string, exceptDeliveryId?: string) {
    const aggregate = await tx.delivery_items.aggregate({
      where: {
        sale_order_item_id: itemId,
        deliveries: {
          status: { in: ['PENDING', 'PREPARING'] },
          ...(exceptDeliveryId ? { id: { not: exceptDeliveryId } } : {}),
        },
      },
      _sum: { quantity: true },
    });

    return aggregate._sum.quantity ?? zero();
  }

  async releaseReservation(
    tx: SalesTx,
    row: stock_reservations,
    productId: string,
    reason: string,
    actorId: string,
  ) {
    const result = await tx.stock_reservations.update({
      where: { id: row.id },
      data: { status: 'RELEASED', release_reason: reason },
    });

    await this.reduceReserved(
      tx,
      row.warehouse_id,
      productId,
      row.quantity,
      actorId,
      'STOCK_RESERVATION',
      row.id,
      reason,
    );

    return result;
  }

  // Delivery batches may consume only part of a reservation. Keep the remainder ACTIVE
  // and create a separate terminal row; the public release endpoint still releases a whole row.
  async take(
    tx: SalesTx,
    itemId: string,
    productId: string,
    warehouseId: string,
    quantity: Prisma.Decimal,
    status: 'CONSUMED' | 'RELEASED',
    actorId: string,
    deliveryId: string,
    reason: string,
  ) {
    const rows = await tx.stock_reservations.findMany({
      where: { sale_order_item_id: itemId, warehouse_id: warehouseId, status: 'ACTIVE' },
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    });
    const total = rows.reduce((sum, row) => sum.plus(row.quantity), zero());

    if (total.lt(quantity)) {
      throw conflict(
        'DELIVERY_NOT_RESERVED',
        'Every shipped item must be fully backed by active reservations',
      );
    }

    let remaining = quantity;

    for (const row of rows) {
      if (remaining.isZero()) {
        break;
      }

      const taken = Prisma.Decimal.min(row.quantity, remaining);
      const data = { status, release_reason: status === 'RELEASED' ? reason : null };

      if (taken.eq(row.quantity)) {
        await tx.stock_reservations.update({ where: { id: row.id }, data });
      } else {
        await tx.stock_reservations.update({
          where: { id: row.id },
          data: { quantity: row.quantity.minus(taken) },
        });
        await tx.stock_reservations.create({
          data: { warehouse_id: warehouseId, sale_order_item_id: itemId, quantity: taken, ...data },
        });
      }

      remaining = remaining.minus(taken);
    }

    await this.reduceReserved(
      tx,
      warehouseId,
      productId,
      quantity,
      actorId,
      'DELIVERY',
      deliveryId,
      reason,
    );
  }

  private async reduceReserved(
    tx: SalesTx,
    warehouseId: string,
    productId: string,
    quantity: Prisma.Decimal,
    actorId: string,
    referenceType: string,
    referenceId: string,
    note: string,
  ) {
    const where = { warehouse_id_product_id: { warehouse_id: warehouseId, product_id: productId } };
    const stock = await tx.inventory.findUnique({ where });

    if (!stock || stock.reserved_quantity.lt(quantity)) {
      throw conflict(
        'INVENTORY_RESERVATION_MISMATCH',
        'Reserved inventory does not match active reservations',
      );
    }

    await tx.inventory.update({ where, data: { reserved_quantity: { decrement: quantity } } });
    await tx.inventory_transactions.create({
      data: {
        warehouse_id: warehouseId,
        product_id: productId,
        type: 'RELEASE',
        quantity,
        created_by: actorId,
        reference_type: referenceType,
        reference_id: referenceId,
        note,
      },
    });
  }
}
