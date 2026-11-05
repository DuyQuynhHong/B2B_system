import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma, type delivery_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, forbidden, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { businessDate, calendarDate } from '../../../common/request-validation.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import { OrderStockService } from '../../inventory/stock-reservations/order-stock.service.js';
import { WarehouseService } from '../../inventory/warehouse/warehouse.service.js';
import type { AuthenticatedUser } from '../../identity/common/identity.types.js';
import {
  activeProducts,
  dateRange,
  shippingAddress,
  type SalesTx,
} from '../../sales/shared/sales-references.js';
import {
  fulfillableStatuses,
  lockSalesOrder,
  requireOrderStatus,
} from '../../sales/shared/order-workflow.js';
import type { SalesOrderDetail } from '../../sales/sales-orders/sales-order.response.js';
import {
  CreateDeliveryDto,
  DeliverDeliveryDto,
  DeliveriesQueryDto,
  DeliveryItemDto,
  UpdateDeliveryDto,
} from './delivery.dto.js';
import {
  deliveryInclude,
  mapDelivery,
  mapDeliveryDetail,
  type DeliveryDetail,
} from './delivery.response.js';

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
    private readonly stock: OrderStockService,
    private readonly warehouses: WarehouseService,
  ) {}

  async list(query: DeliveriesQueryDto) {
    const where: Prisma.deliveriesWhereInput = {
      sales_order_id: query.salesOrderId,
      assigned_to: query.assignedTo,
      status: query.status,
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
      delivery_date: dateRange(query.fromDate, query.toDate),
    };
    const [rows, total] = await Promise.all([
      this.prisma.deliveries.findMany({
        where,
        orderBy: [{ delivery_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.deliveries.count({ where }),
    ]);

    return paginate(rows.map(mapDelivery), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapDeliveryDetail(await this.find(this.prisma, id));
  }

  create(orderId: string, dto: CreateDeliveryDto) {
    return this.writes.run(async (tx) => {
      const order = await lockSalesOrder(tx, orderId);

      requireOrderStatus(order, fulfillableStatuses);
      const warehouse = await this.warehouses.getActive(tx);
      const addressId = dto.shippingAddressId ?? order.shipping_address_id;

      await this.validate(tx, order, addressId, dto.deliveryDate, dto.assignedTo, dto.items);
      const batch = (await tx.deliveries.count({ where: { sales_order_id: order.id } })) + 1;

      return mapDeliveryDetail(
        await tx.deliveries.create({
          data: {
            code: 'DL-' + randomBytes(12).toString('hex').toUpperCase(),
            batch_no: String(batch).padStart(3, '0'),
            warehouse_id: warehouse.id,
            sales_order_id: order.id,
            shipping_address_id: addressId,
            assigned_to: dto.assignedTo,
            delivery_date: dto.deliveryDate ? calendarDate(dto.deliveryDate) : null,
            note: dto.note,
            delivery_items: { create: this.itemData(dto.items) },
          },
          include: deliveryInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateDeliveryDto) {
    return this.mutate(id, async (tx, row, order) => {
      this.requireStatus(row, ['PENDING']);
      requireOrderStatus(order, fulfillableStatuses);
      const items =
        dto.items ??
        row.delivery_items.map((item) => ({
          saleOrderItemId: item.sale_order_item_id,
          quantity: item.quantity.toString(),
        }));
      const addressId = dto.shippingAddressId ?? row.shipping_address_id;
      const date =
        dto.deliveryDate === undefined
          ? row.delivery_date?.toISOString().slice(0, 10)
          : dto.deliveryDate;
      const assignedTo = dto.assignedTo === undefined ? row.assigned_to : dto.assignedTo;

      await this.validate(tx, order, addressId, date, assignedTo, items, id);

      return mapDeliveryDetail(
        await tx.deliveries.update({
          where: { id },
          data: {
            shipping_address_id: addressId,
            delivery_date: date ? calendarDate(date) : null,
            assigned_to: assignedTo,
            ...(dto.note !== undefined ? { note: dto.note } : {}),
            ...(dto.items
              ? { delivery_items: { deleteMany: {}, create: this.itemData(dto.items) } }
              : {}),
          },
          include: deliveryInclude,
        }),
      );
    });
  }

  prepare(id: string) {
    return this.mutate(id, async (tx, row, order) => {
      this.requireStatus(row, ['PENDING']);
      requireOrderStatus(order, fulfillableStatuses);
      await this.validate(
        tx,
        order,
        row.shipping_address_id,
        row.delivery_date?.toISOString().slice(0, 10),
        row.assigned_to,
        row.delivery_items.map((item) => ({
          saleOrderItemId: item.sale_order_item_id,
          quantity: item.quantity.toString(),
        })),
        id,
      );
      const updated = await tx.deliveries.update({
        where: { id },
        data: { status: 'PREPARING' },
        include: deliveryInclude,
      });

      await this.refreshOrderStatus(tx, order);

      return mapDeliveryDetail(updated);
    });
  }

  ship(id: string, actorId: string) {
    return this.mutate(id, async (tx, row, order) => {
      this.requireStatus(row, ['PREPARING']);
      requireOrderStatus(order, fulfillableStatuses);
      const warehouse = await this.warehouses.getActive(tx);

      if (warehouse.id !== row.warehouse_id) {
        throw conflict(
          'DELIVERY_WAREHOUSE_CHANGED',
          'The delivery warehouse is no longer the active default warehouse',
        );
      }

      await shippingAddress(tx, row.shipping_address_id, order.customer_id);
      await this.assignee(tx, row.assigned_to);
      await activeProducts(
        tx,
        row.delivery_items.map((item) => item.sale_order_items.product_id),
      );
      await this.stock.lockStock(
        tx,
        warehouse.id,
        row.delivery_items.map((item) => item.sale_order_items.product_id),
      );
      const inventoryChanges = [];

      for (const line of [...row.delivery_items].sort((a, b) =>
        a.sale_order_items.product_id.localeCompare(b.sale_order_items.product_id),
      )) {
        const item = order.sale_order_items.find((item) => item.id === line.sale_order_item_id)!;

        if (line.quantity.gt(item.quantity.minus(item.delivered_quantity))) {
          throw conflict(
            'DELIVERY_QUANTITY_EXCEEDED',
            'Delivery quantity exceeds the unshipped order quantity',
          );
        }

        const where = {
          warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: item.product_id },
        };
        const before = await tx.inventory.findUniqueOrThrow({ where });

        if (before.quantity.lt(line.quantity)) {
          throw conflict(
            'INSUFFICIENT_STOCK',
            'There is insufficient physical stock to ship this delivery',
          );
        }

        await this.stock.take(
          tx,
          item.id,
          item.product_id,
          warehouse.id,
          line.quantity,
          'CONSUMED',
          actorId,
          id,
          'Reservation consumed by shipment',
        );
        const after = await tx.inventory.update({
          where,
          data: { quantity: { decrement: line.quantity } },
        });

        if (after.quantity.lt(after.reserved_quantity)) {
          throw conflict(
            'INVENTORY_RESERVATION_MISMATCH',
            'Shipping would consume stock reserved for another order',
          );
        }

        await tx.sale_order_items.update({
          where: { id: item.id },
          data: { delivered_quantity: { increment: line.quantity } },
        });
        await tx.inventory_transactions.create({
          data: {
            warehouse_id: warehouse.id,
            product_id: item.product_id,
            type: 'DELIVERY',
            quantity: line.quantity,
            reference_type: 'DELIVERY',
            reference_id: id,
            created_by: actorId,
          },
        });
        inventoryChanges.push({
          productId: item.product_id,
          beforeQuantity: before.quantity.toFixed(3),
          shippedQuantity: line.quantity.toFixed(3),
          afterQuantity: after.quantity.toFixed(3),
          beforeReservedQuantity: before.reserved_quantity.toFixed(3),
          afterReservedQuantity: after.reserved_quantity.toFixed(3),
        });
      }

      const updated = await tx.deliveries.update({
        where: { id },
        data: { status: 'SHIPPED' },
        include: deliveryInclude,
      });

      await this.refreshOrderStatus(tx, order);

      return { delivery: mapDeliveryDetail(updated), inventoryChanges };
    });
  }

  deliver(id: string, dto: DeliverDeliveryDto, actor: Pick<AuthenticatedUser, 'id' | 'role'>) {
    return this.mutate(id, async (tx, row, order) => {
      this.requireStatus(row, ['SHIPPED']);
      this.requireAssignee(row, actor);
      const deliveredAt = dto.deliveredAt ? new Date(dto.deliveredAt) : new Date();

      if (
        !Number.isFinite(deliveredAt.getTime()) ||
        deliveredAt > new Date() ||
        businessDate(deliveredAt) < order.order_date
      ) {
        throw badRequest(
          'DELIVERY_INVALID_TIMESTAMP',
          'deliveredAt must be a valid timestamp between the order date and the current time',
        );
      }

      const updated = await tx.deliveries.update({
        where: { id },
        data: {
          status: 'DELIVERED',
          delivered_at: deliveredAt,
          received_by: dto.receivedBy,
          ...(dto.note !== undefined
            ? { note: [row.note, dto.note].filter(Boolean).join('\n') }
            : {}),
        },
        include: deliveryInclude,
      });

      await this.refreshOrderStatus(tx, order);

      return mapDeliveryDetail(updated);
    });
  }

  fail(id: string, reason: string, actor: Pick<AuthenticatedUser, 'id' | 'role'>) {
    return this.mutate(id, async (tx, row, order) => {
      this.requireStatus(row, ['SHIPPED']);
      this.requireAssignee(row, actor);
      const updated = await tx.deliveries.update({
        where: { id },
        data: { status: 'FAILED', failure_reason: reason },
        include: deliveryInclude,
      });

      // Shipped stock remains out. Reconciliation/returns are a separate workflow.
      await this.refreshOrderStatus(tx, order);

      return mapDeliveryDetail(updated);
    });
  }

  cancel(id: string, reason: string, actorId: string) {
    return this.mutate(id, async (tx, row, order) => {
      this.requireStatus(row, ['PENDING', 'PREPARING']);
      requireOrderStatus(order, fulfillableStatuses);
      await this.stock.lockStock(
        tx,
        row.warehouse_id,
        row.delivery_items.map((item) => item.sale_order_items.product_id),
      );

      for (const line of row.delivery_items) {
        const item = order.sale_order_items.find((item) => item.id === line.sale_order_item_id)!;
        const reservedHere = item.stock_reservations
          .filter((reservation) => reservation.warehouse_id === row.warehouse_id)
          .reduce((sum, reservation) => sum.plus(reservation.quantity), new Prisma.Decimal(0));
        const otherQueued = await this.stock.queuedQuantity(tx, item.id, id);
        const release = Prisma.Decimal.max(
          0,
          Prisma.Decimal.min(line.quantity, reservedHere.minus(otherQueued)),
        );

        if (release.gt(0)) {
          await this.stock.take(
            tx,
            item.id,
            item.product_id,
            row.warehouse_id,
            release,
            'RELEASED',
            actorId,
            id,
            reason,
          );
        }
      }

      const updated = await tx.deliveries.update({
        where: { id },
        data: { status: 'CANCELLED', cancel_reason: reason },
        include: deliveryInclude,
      });

      await this.refreshOrderStatus(tx, order);

      return mapDeliveryDetail(updated);
    });
  }

  private async validate(
    tx: SalesTx,
    order: SalesOrderDetail,
    addressId: string,
    date: string | null | undefined,
    assignedTo: string | null | undefined,
    items: DeliveryItemDto[],
    exceptId?: string,
  ) {
    await shippingAddress(tx, addressId, order.customer_id);
    await this.assignee(tx, assignedTo);

    if (date && calendarDate(date) < order.order_date) {
      throw badRequest('DELIVERY_INVALID_DATE', 'deliveryDate must be on or after orderDate');
    }

    if (!items.length) {
      throw badRequest('DELIVERY_ITEMS_REQUIRED', 'At least one delivery item is required');
    }

    const seen = new Set<string>();

    for (const line of items) {
      const id = line.saleOrderItemId.toLowerCase();

      if (seen.has(id)) {
        throw badRequest(
          'DELIVERY_DUPLICATE_ITEM',
          'An order item may appear only once per delivery',
        );
      }

      seen.add(id);
      const item = order.sale_order_items.find((item) => item.id === id);

      if (!item) {
        throw badRequest(
          'DELIVERY_ITEM_NOT_IN_ORDER',
          'Every delivery item must belong to the selected sales order',
        );
      }

      const queued = await this.stock.queuedQuantity(tx, id, exceptId);

      if (
        new Prisma.Decimal(line.quantity).gt(
          item.quantity.minus(item.delivered_quantity).minus(queued),
        )
      ) {
        throw conflict(
          'DELIVERY_QUANTITY_EXCEEDED',
          'Delivery quantities exceed the remaining order quantity after existing batches',
        );
      }
    }

    // A delivery can be planned before stock arrives; ship revalidates its reservations.
    const productIds = order.sale_order_items
      .filter((item) => seen.has(item.id))
      .map((item) => item.product_id);

    await activeProducts(tx, productIds);
  }

  private async assignee(tx: SalesTx, id?: string | null) {
    if (!id) {
      return;
    }

    const user = await tx.users.findUnique({ where: { id }, select: { role: true, status: true } });

    if (!user || user.status !== 'ACTIVE' || user.role !== 'DELIVERY') {
      throw badRequest(
        'DELIVERY_INVALID_ASSIGNEE',
        'assignedTo must identify an active DELIVERY user',
      );
    }
  }

  private requireAssignee(row: DeliveryDetail, actor: Pick<AuthenticatedUser, 'id' | 'role'>) {
    if (actor.role === 'DELIVERY' && row.assigned_to !== actor.id.toLowerCase()) {
      throw forbidden(
        'DELIVERY_NOT_ASSIGNED',
        'Only the assigned delivery staff member can record this handover',
      );
    }
  }

  private itemData(items: DeliveryItemDto[]) {
    return items.map((item) => ({
      sale_order_item_id: item.saleOrderItemId.toLowerCase(),
      quantity: new Prisma.Decimal(item.quantity),
    }));
  }

  private requireStatus(row: DeliveryDetail, allowed: delivery_status[]) {
    if (!allowed.includes(row.status)) {
      throw conflict(
        'DELIVERY_INVALID_STATUS',
        `This operation is not allowed for a ${row.status} delivery`,
      );
    }
  }

  private async find(tx: SalesTx, id: string) {
    const row = await tx.deliveries.findUnique({ where: { id }, include: deliveryInclude });

    if (!row) {
      throw notFound('DELIVERY_NOT_FOUND', 'Delivery not found');
    }

    return row;
  }

  private mutate<T>(
    id: string,
    operation: (tx: SalesTx, row: DeliveryDetail, order: SalesOrderDetail) => Promise<T>,
  ) {
    return this.writes.run(async (tx) => {
      const initial = await this.find(tx, id);
      const order = await lockSalesOrder(tx, initial.sales_order_id);

      await tx.$queryRaw`SELECT id FROM deliveries WHERE id = ${id}::uuid FOR UPDATE`;

      return operation(tx, await this.find(tx, id), order);
    });
  }

  private async refreshOrderStatus(tx: SalesTx, order: SalesOrderDetail) {
    const rows = await tx.deliveries.findMany({
      where: { sales_order_id: order.id },
      include: { delivery_items: true },
    });
    const successful = new Map<string, Prisma.Decimal>();

    for (const row of rows.filter((row) => row.status === 'DELIVERED')) {
      for (const item of row.delivery_items) {
        successful.set(
          item.sale_order_item_id,
          (successful.get(item.sale_order_item_id) ?? new Prisma.Decimal(0)).plus(item.quantity),
        );
      }
    }

    const full = order.sale_order_items.every((item) => successful.get(item.id)?.eq(item.quantity));
    const status = full
      ? 'DELIVERED'
      : successful.size
        ? 'PARTIALLY_DELIVERED'
        : rows.some((row) => ['PREPARING', 'SHIPPED', 'FAILED'].includes(row.status))
          ? 'PROCESSING'
          : 'CONFIRMED';

    await tx.sales_orders.update({ where: { id: order.id }, data: { status } });
  }
}
