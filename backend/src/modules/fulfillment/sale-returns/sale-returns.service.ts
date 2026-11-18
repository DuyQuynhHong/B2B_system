import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma, type sale_return_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { documentTimestampRange } from '../../../common/document-query.js';
import { paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import { mapApprovalRequest } from '../../approvals/approval-request.mapper.js';
import { lockSalesOrder } from '../../sales/shared/order-workflow.js';
import { OrderStockService } from '../../inventory/stock-reservations/order-stock.service.js';
import { WarehouseService } from '../../inventory/warehouse/warehouse.service.js';
import { CreateSaleReturnDto, SaleReturnItemDto, SaleReturnsQueryDto } from './sale-return.dto.js';
import {
  saleReturnInclude,
  mapSaleReturn,
  mapSaleReturnDetail,
  type SaleReturnDetail,
} from './sale-return.response.js';

@Injectable()
export class SaleReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
    private readonly warehouses: WarehouseService,
    private readonly stock: OrderStockService,
  ) {}

  async list(query: SaleReturnsQueryDto) {
    const where: Prisma.sale_returnsWhereInput = {
      status: query.status,
      sales_order_id: query.salesOrderId,
      created_at: documentTimestampRange(query.from, query.to),
      ...(query.customerId ? { sales_orders: { customer_id: query.customerId } } : {}),
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.sale_returns.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.sale_returns.count({ where }),
    ]);

    return paginate(rows.map(mapSaleReturn), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapSaleReturnDetail(await this.find(this.prisma, id));
  }

  create(dto: CreateSaleReturnDto, actorId: string) {
    return this.writes.run(async (tx) => {
      const order = await lockSalesOrder(tx, dto.salesOrderId);

      if (['DRAFT', 'CANCELLED'].includes(order.status)) {
        throw conflict(
          'RETURN_ORDER_INVALID_STATUS',
          'Returns require a fulfilled or partially fulfilled order',
        );
      }

      if (dto.requestedByContactId) {
        const contact = await tx.customer_contacts.findFirst({
          where: { id: dto.requestedByContactId, deleted_at: null },
        });

        if (!contact || contact.customer_id !== order.customer_id) {
          throw badRequest(
            'RETURN_CONTACT_MISMATCH',
            'The contact must belong to the sales order customer',
          );
        }
      }

      const orderItems = new Set(order.sale_order_items.map((item) => item.id));

      if (dto.items.some((item) => !orderItems.has(item.saleOrderItemId.toLowerCase()))) {
        throw badRequest(
          'RETURN_ITEM_NOT_IN_ORDER',
          'Every return item must belong to the selected sales order',
        );
      }

      await this.validateQuantities(tx, order.id, dto.items);

      return mapSaleReturnDetail(
        await tx.sale_returns.create({
          data: {
            code: 'SR-' + randomBytes(12).toString('hex').toUpperCase(),
            sales_order_id: order.id,
            created_by: actorId,
            requested_by_contact_id: dto.requestedByContactId,
            reason: dto.reason,
            sale_return_items: {
              create: dto.items.map((item) => ({
                sale_order_item_id: item.saleOrderItemId.toLowerCase(),
                quantity: item.quantity,
                condition: item.condition,
                note: item.note,
              })),
            },
          },
          include: saleReturnInclude,
        }),
      );
    });
  }

  submit(id: string, reason: string | undefined, actorId: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['REQUESTED']);
      await this.validateQuantities(tx, row.sales_order_id, this.items(row), id);
      const pending = await tx.approval_requests.count({
        where: { type: 'SALE_RETURN', reference_id: id, status: 'PENDING' },
      });

      if (pending) {
        throw conflict('RETURN_ALREADY_SUBMITTED', 'This return already has a pending approval');
      }

      const approval = await tx.approval_requests.create({
        data: { type: 'SALE_RETURN', reference_id: id, reason, requested_by: actorId },
      });

      return { saleReturn: mapSaleReturnDetail(row), approval: mapApprovalRequest(approval) };
    });
  }

  receive(id: string, actorId: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['APPROVED']);
      await this.validateQuantities(tx, row.sales_order_id, this.items(row), id);
      const warehouse = await this.warehouses.getActive(tx);
      const restock = row.sale_return_items
        .filter((item) => item.condition === 'RESALABLE')
        .sort((a, b) => a.sale_order_items.product_id.localeCompare(b.sale_order_items.product_id));

      await this.stock.lockStock(
        tx,
        warehouse.id,
        restock.map((item) => item.sale_order_items.product_id),
      );
      const inventoryChanges = [];

      for (const item of restock) {
        const productId = item.sale_order_items.product_id;
        const where = {
          warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: productId },
        };
        const before = await tx.inventory.findUniqueOrThrow({ where });
        const after = before.quantity.plus(item.quantity);

        if (after.gte('1000000000000000')) {
          throw badRequest(
            'INVENTORY_QUANTITY_OVERFLOW',
            'Returned quantity exceeds inventory capacity',
          );
        }

        await tx.inventory.update({ where, data: { quantity: after } });
        await tx.inventory_transactions.create({
          data: {
            warehouse_id: warehouse.id,
            product_id: productId,
            type: 'CUSTOMER_RETURN',
            quantity: item.quantity,
            reference_type: 'SALE_RETURN',
            reference_id: id,
            created_by: actorId,
            note: item.note ?? row.reason,
          },
        });
        inventoryChanges.push({
          productId,
          restockedQuantity: item.quantity.toFixed(3),
          beforeQuantity: before.quantity.toFixed(3),
          afterQuantity: after.toFixed(3),
        });
      }

      const updated = await tx.sale_returns.update({
        where: { id },
        data: { status: 'RECEIVED' },
        include: saleReturnInclude,
      });

      return { saleReturn: mapSaleReturnDetail(updated), inventoryChanges };
    });
  }

  complete(id: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['RECEIVED']);

      return mapSaleReturnDetail(
        await tx.sale_returns.update({
          where: { id },
          data: { status: 'COMPLETED' },
          include: saleReturnInclude,
        }),
      );
    });
  }

  cancel(id: string, reason: string, actorId: string) {
    return this.mutate(id, async (tx, row) => {
      this.status(row, ['REQUESTED', 'APPROVED', 'REJECTED']);
      await tx.approval_requests.updateMany({
        where: { type: 'SALE_RETURN', reference_id: id, status: 'PENDING' },
        data: { status: 'CANCELLED', reason, processed_by: actorId, processed_at: new Date() },
      });

      return mapSaleReturnDetail(
        await tx.sale_returns.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            reason: row.reason + '\nCancellation reason: ' + reason,
          },
          include: saleReturnInclude,
        }),
      );
    });
  }

  private async validateQuantities(
    tx: Prisma.TransactionClient,
    orderId: string,
    items: Pick<SaleReturnItemDto, 'saleOrderItemId' | 'quantity'>[],
    exceptId?: string,
  ) {
    const ids = items.map((item) => item.saleOrderItemId.toLowerCase());

    if (!ids.length || new Set(ids).size !== ids.length) {
      throw badRequest('RETURN_INVALID_ITEMS', 'Return items must not be empty or duplicated');
    }

    const delivered = await tx.delivery_items.groupBy({
      by: ['sale_order_item_id'],
      where: {
        sale_order_item_id: { in: ids },
        deliveries: { sales_order_id: orderId, status: 'DELIVERED' },
      },
      _sum: { quantity: true },
    });
    const used = await tx.sale_return_items.groupBy({
      by: ['sale_order_item_id'],
      where: {
        sale_order_item_id: { in: ids },
        sale_returns: {
          sales_order_id: orderId,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
          ...(exceptId ? { id: { not: exceptId } } : {}),
        },
      },
      _sum: { quantity: true },
    });
    const successful = new Map(
      delivered.map((line) => [line.sale_order_item_id, line._sum.quantity!]),
    );
    const existing = new Map(used.map((line) => [line.sale_order_item_id, line._sum.quantity!]));

    for (const item of items) {
      const id = item.saleOrderItemId.toLowerCase();
      const claimed = new Prisma.Decimal(item.quantity).plus(existing.get(id) ?? 0);

      if (claimed.gt(successful.get(id) ?? 0)) {
        throw conflict(
          'RETURN_QUANTITY_EXCEEDED',
          'Requested and accepted returns cannot exceed successfully delivered quantity',
        );
      }
    }
  }

  private items(row: SaleReturnDetail) {
    return row.sale_return_items.map((item) => ({
      saleOrderItemId: item.sale_order_item_id,
      quantity: item.quantity.toString(),
    }));
  }

  private status(row: SaleReturnDetail, allowed: sale_return_status[]) {
    if (!allowed.includes(row.status)) {
      throw conflict(
        'RETURN_INVALID_STATUS',
        'This operation is not allowed for a ' + row.status + ' return',
      );
    }
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const row = await tx.sale_returns.findUnique({ where: { id }, include: saleReturnInclude });

    if (!row) {
      throw notFound('SALE_RETURN_NOT_FOUND', 'Sale return not found');
    }

    return row;
  }

  private mutate<T>(
    id: string,
    operation: (tx: Prisma.TransactionClient, row: SaleReturnDetail) => Promise<T>,
  ) {
    return this.writes.run(async (tx) => {
      const initial = await this.find(tx, id);

      await lockSalesOrder(tx, initial.sales_order_id);
      await tx.$queryRaw`SELECT id FROM sale_returns WHERE id = ${id}::uuid FOR UPDATE`;

      return operation(tx, await this.find(tx, id));
    });
  }
}
