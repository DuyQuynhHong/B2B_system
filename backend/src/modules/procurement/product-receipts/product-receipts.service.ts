import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { isPrismaError, isPrismaTransactionConflict } from '../../../common/prisma-errors.js';
import { businessDate, calendarDate } from '../../../common/request-validation.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { WarehouseService } from '../../inventory/warehouse/warehouse.service.js';
import {
  CancelProductReceiptDto,
  CreateProductReceiptDto,
  ProductReceiptItemDto,
  ProductReceiptsQueryDto,
  UpdateProductReceiptDto,
} from './product-receipt.dto.js';
import {
  mapReceipt,
  mapReceiptDetail,
  receiptInclude,
  type ReceiptDetail,
} from './product-receipt.response.js';

type Tx = Prisma.TransactionClient;
const orderInclude = {
  import_order_items: { include: { products: { select: { status: true } } } },
} satisfies Prisma.import_ordersInclude;

type ReceiptOrder = Prisma.import_ordersGetPayload<{ include: typeof orderInclude }>;

@Injectable()
export class ProductReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly warehouses: WarehouseService,
  ) {}

  async list(query: ProductReceiptsQueryDto) {
    if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
      throw badRequest('RECEIPT_INVALID_DATE_RANGE', 'fromDate must be on or before toDate');
    }

    const warehouse = await this.warehouses.getDefault();
    const where: Prisma.product_receiptsWhereInput = {
      warehouse_id: warehouse.id,
      import_order_id: query.importOrderId,
      status: query.status,
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
      ...(query.fromDate || query.toDate
        ? {
            received_date: {
              ...(query.fromDate ? { gte: calendarDate(query.fromDate) } : {}),
              ...(query.toDate ? { lte: calendarDate(query.toDate) } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.product_receipts.findMany({
        where,
        orderBy: [{ received_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.product_receipts.count({ where }),
    ]);

    return paginate(rows.map(mapReceipt), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapReceiptDetail(await this.find(this.prisma, id));
  }

  create(dto: CreateProductReceiptDto, actorId: string) {
    return this.write(async (tx) => {
      await this.lockOrders(tx, [dto.importOrderId]);
      const order = await this.order(tx, dto.importOrderId);

      this.validate(order, dto.receivedDate, dto.items);
      const warehouse = await this.warehouses.getActive(tx);

      return mapReceiptDetail(
        await tx.product_receipts.create({
          data: {
            code: 'PR-' + randomBytes(12).toString('hex').toUpperCase(),
            import_order_id: order.id,
            warehouse_id: warehouse.id,
            received_by: actorId,
            received_date: calendarDate(dto.receivedDate),
            note: dto.note ?? null,
            product_receipt_items: { create: this.itemData(dto.items) },
          },
          include: receiptInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateProductReceiptDto) {
    return this.mutate(id, dto.importOrderId, async (tx, current) => {
      this.requireDraft(current);
      const newOrderId = dto.importOrderId ?? current.import_order_id;

      if (newOrderId.toLowerCase() !== current.import_order_id.toLowerCase() && !dto.items) {
        throw badRequest(
          'RECEIPT_ITEMS_REQUIRED',
          'Supply replacement items when changing the import order',
        );
      }

      const order = await this.order(tx, newOrderId);
      const date = dto.receivedDate ?? current.received_date.toISOString().slice(0, 10);
      const items =
        dto.items ??
        current.product_receipt_items.map((item) => ({
          importOrderItemId: item.import_order_item_id,
          quantity: item.quantity.toString(),
          note: item.note,
        }));

      this.validate(order, date, items);
      const warehouse = await this.warehouses.getActive(tx);

      if (warehouse.id !== current.warehouse_id) {
        throw conflict(
          'RECEIPT_WAREHOUSE_CHANGED',
          'The receipt warehouse is no longer the active default warehouse',
        );
      }

      return mapReceiptDetail(
        await tx.product_receipts.update({
          where: { id },
          data: {
            import_order_id: order.id,
            received_date: calendarDate(date),
            ...(dto.note !== undefined ? { note: dto.note } : {}),
            ...(dto.items
              ? { product_receipt_items: { deleteMany: {}, create: this.itemData(dto.items) } }
              : {}),
          },
          include: receiptInclude,
        }),
      );
    });
  }

  post(id: string, actorId: string) {
    return this.mutate(id, undefined, async (tx, current) => {
      this.requireDraft(current);
      const order = await this.order(tx, current.import_order_id);
      const items = current.product_receipt_items.map((item) => ({
        importOrderItemId: item.import_order_item_id,
        quantity: item.quantity.toString(),
        note: item.note,
      }));

      this.validate(order, current.received_date.toISOString().slice(0, 10), items);

      if (current.received_date > businessDate()) {
        throw badRequest('RECEIPT_FUTURE_DATE', 'A future-dated receipt cannot be posted');
      }

      const warehouse = await this.warehouses.getActive(tx);

      if (warehouse.id !== current.warehouse_id) {
        throw conflict(
          'RECEIPT_WAREHOUSE_CHANGED',
          'The receipt warehouse is no longer the active default warehouse',
        );
      }

      const byId = new Map(order.import_order_items.map((item) => [item.id, item]));
      const inventoryChanges = [];

      // All stock writers must acquire inventory rows in product ID order.
      for (const line of [...items].sort((a, b) =>
        byId
          .get(a.importOrderItemId)!
          .product_id.localeCompare(byId.get(b.importOrderItemId)!.product_id),
      )) {
        const item = byId.get(line.importOrderItemId)!;
        const quantity = new Prisma.Decimal(line.quantity);
        const where = {
          warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: item.product_id },
        };

        await tx.inventory.upsert({
          where,
          create: {
            warehouse_id: warehouse.id,
            product_id: item.product_id,
            quantity: 0,
            reserved_quantity: 0,
          },
          update: {},
        });
        await tx.$queryRaw`SELECT id FROM inventory WHERE warehouse_id = ${warehouse.id}::uuid AND product_id = ${item.product_id}::uuid FOR UPDATE`;
        const before = await tx.inventory.findUniqueOrThrow({ where });
        const after = before.quantity.plus(quantity);

        if (after.gte('1000000000000000')) {
          throw badRequest(
            'INVENTORY_QUANTITY_OVERFLOW',
            'Received quantity exceeds inventory numeric(18,3) capacity',
          );
        }

        await tx.inventory.update({ where, data: { quantity: { increment: quantity } } });
        await tx.import_order_items.update({
          where: { id: item.id },
          data: { received_quantity: { increment: quantity } },
        });
        await tx.inventory_transactions.create({
          data: {
            warehouse_id: warehouse.id,
            product_id: item.product_id,
            type: 'RECEIPT',
            quantity,
            reference_type: 'PRODUCT_RECEIPT',
            reference_id: id,
            created_by: actorId,
            note: line.note ?? current.note,
          },
        });
        inventoryChanges.push({
          productId: item.product_id,
          beforeQuantity: before.quantity.toFixed(3),
          delta: quantity.toFixed(3),
          afterQuantity: after.toFixed(3),
        });
      }

      const received = await tx.import_order_items.findMany({
        where: { import_order_id: order.id },
        select: { quantity: true, received_quantity: true },
      });
      const status = received.every((item) => item.received_quantity.equals(item.quantity))
        ? ('RECEIVED' as const)
        : ('PARTIALLY_RECEIVED' as const);

      await tx.import_orders.update({ where: { id: order.id }, data: { status } });
      const receipt = await tx.product_receipts.update({
        where: { id },
        data: { status: 'POSTED' },
        include: receiptInclude,
      });

      return { receipt: mapReceiptDetail(receipt), inventoryChanges, importOrderStatus: status };
    });
  }

  cancel(id: string, dto: CancelProductReceiptDto) {
    return this.mutate(id, undefined, async (tx, current) => {
      this.requireDraft(current);

      return mapReceiptDetail(
        await tx.product_receipts.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            note: [current.note, 'Cancellation reason: ' + dto.reason].filter(Boolean).join('\n'),
          },
          include: receiptInclude,
        }),
      );
    });
  }

  private requireDraft(receipt: ReceiptDetail) {
    if (receipt.status !== 'DRAFT') {
      throw conflict(
        'RECEIPT_INVALID_STATUS',
        `Only a DRAFT receipt can be changed; current status is ${receipt.status}`,
      );
    }
  }

  private validate(order: ReceiptOrder, receivedDate: string, items: ProductReceiptItemDto[]) {
    if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(order.status)) {
      throw conflict(
        'RECEIPT_ORDER_INVALID_STATUS',
        'Receipts require an APPROVED or PARTIALLY_RECEIVED import order',
      );
    }

    if (calendarDate(receivedDate) < order.order_date) {
      throw badRequest(
        'RECEIPT_INVALID_DATE',
        'receivedDate must be on or after the import order date',
      );
    }

    if (!items.length) {
      throw badRequest('RECEIPT_ITEMS_REQUIRED', 'At least one receipt item is required');
    }

    const seen = new Set<string>();

    for (const line of items) {
      const id = line.importOrderItemId.toLowerCase();

      if (seen.has(id)) {
        throw badRequest(
          'RECEIPT_DUPLICATE_ITEM',
          'An import order item may appear only once per receipt',
        );
      }

      seen.add(id);
      const item = order.import_order_items.find((item) => item.id === id);

      if (!item) {
        throw badRequest(
          'RECEIPT_ITEM_NOT_IN_ORDER',
          'Every receipt item must belong to the selected import order',
        );
      }

      if (item.products.status !== 'ACTIVE') {
        throw conflict(
          'PRODUCT_INACTIVE',
          'All receipt products must be active before receiving stock',
        );
      }

      if (new Prisma.Decimal(line.quantity).gt(item.quantity.minus(item.received_quantity))) {
        throw conflict(
          'RECEIPT_QUANTITY_EXCEEDED',
          'Receipt quantity exceeds the remaining quantity of an import order item',
        );
      }
    }
  }

  private itemData(items: ProductReceiptItemDto[]) {
    return items.map((item) => ({
      import_order_item_id: item.importOrderItemId.toLowerCase(),
      quantity: new Prisma.Decimal(item.quantity),
      note: item.note ?? null,
    }));
  }

  private async find(tx: Tx, id: string) {
    const receipt = await tx.product_receipts.findUnique({
      where: { id },
      include: receiptInclude,
    });

    if (!receipt) {
      throw notFound('RECEIPT_NOT_FOUND', 'Product receipt not found');
    }

    return receipt;
  }

  private async order(tx: Tx, id: string) {
    const order = await tx.import_orders.findUnique({ where: { id }, include: orderInclude });

    if (!order) {
      throw notFound('IMPORT_ORDER_NOT_FOUND', 'Import order not found');
    }

    return order;
  }

  private async lockOrders(tx: Tx, ids: string[]) {
    for (const id of [...new Set(ids.map((id) => id.toLowerCase()))].sort()) {
      await tx.$queryRaw`SELECT id FROM import_orders WHERE id = ${id}::uuid FOR UPDATE`;
    }
  }

  private mutate<T>(
    id: string,
    nextOrderId: string | undefined,
    operation: (tx: Tx, current: ReceiptDetail) => Promise<T>,
  ) {
    return this.write(async (tx) => {
      const initial = await this.find(tx, id);

      await this.lockOrders(tx, [initial.import_order_id, ...(nextOrderId ? [nextOrderId] : [])]);
      await tx.$queryRaw`SELECT id FROM product_receipts WHERE id = ${id}::uuid FOR UPDATE`;
      const current = await this.find(tx, id);

      if (current.import_order_id !== initial.import_order_id) {
        throw conflict(
          'RECEIPT_CONCURRENT_MODIFICATION',
          'Receipt import order changed concurrently; reload and retry',
        );
      }

      return operation(tx, current);
    });
  }

  private async write<T>(operation: (tx: Tx) => Promise<T>) {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 30000,
        maxWait: 10000,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw notFound(
          'RECEIPT_REFERENCE_NOT_FOUND',
          'Receipt or a referenced record no longer exists',
        );
      }

      if (isPrismaError(error, 'P2003')) {
        throw conflict('RECEIPT_REFERENCE_CHANGED', 'Receipt references changed; reload and retry');
      }

      if (isPrismaError(error, 'P2002') || isPrismaTransactionConflict(error)) {
        throw conflict(
          'RECEIPT_CONCURRENT_MODIFICATION',
          'Receipt or stock changed concurrently; reload and retry',
        );
      }

      throw error;
    }
  }
}
