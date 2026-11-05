import { isPrismaError, isPrismaTransactionConflict } from '../../../common/prisma-errors.js';
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma, type import_order_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate, type PaginatedResult } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateImportOrderDto } from './dto/create-import-order.dto.js';
import { UpdateImportOrderDto } from './dto/update-import-order.dto.js';
import { ListImportOrdersQueryDto } from './dto/list-import-orders-query.dto.js';
import { CancelImportOrderDto, ImportOrderActionDto } from './dto/import-order-action.dto.js';
import {
  calculateImportOrder,
  orderDate,
  validateExpectedDate,
} from './import-order-calculation.js';
import {
  importOrderDetailInclude,
  toImportOrderDetailResponse,
  toImportOrderResponse,
  type ImportOrderDetail,
} from './import-order.mapper.js';
import type {
  ImportOrderDetailResponse,
  ImportOrderResponse,
} from './import-order-response.interface.js';

type Transaction = Prisma.TransactionClient;

@Injectable()
export class ImportOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListImportOrdersQueryDto): Promise<PaginatedResult<ImportOrderResponse>> {
    if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
      throw badRequest('IMPORT_ORDER_INVALID_DATE_RANGE', 'fromDate must be on or before toDate');
    }

    const where: Prisma.import_ordersWhereInput = {
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
      ...(query.supplierId ? { supplier_id: query.supplierId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.fromDate || query.toDate
        ? {
            order_date: {
              ...(query.fromDate ? { gte: orderDate(query.fromDate) } : {}),
              ...(query.toDate ? { lte: orderDate(query.toDate) } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.import_orders.findMany({
        where,
        orderBy: [{ order_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.import_orders.count({ where }),
    ]);

    return paginate(rows.map(toImportOrderResponse), total, query.page, query.limit);
  }

  async get(id: string): Promise<ImportOrderDetailResponse> {
    return toImportOrderDetailResponse(await this.findOrder(this.prisma, id));
  }

  create(dto: CreateImportOrderDto, userId: string): Promise<ImportOrderDetailResponse> {
    const date = orderDate(dto.orderDate);
    const expected = dto.expectedDate ? orderDate(dto.expectedDate) : null;

    validateExpectedDate(date, expected);
    const calculated = calculateImportOrder(dto.items);

    return this.write(async (tx) => {
      await this.requireActiveReferences(
        tx,
        dto.supplierId,
        calculated.lines.map((line) => line.product_id),
      );
      const row = await tx.import_orders.create({
        data: {
          code: 'IO-' + randomBytes(12).toString('hex').toUpperCase(),
          supplier_id: dto.supplierId,
          created_by: userId,
          order_date: date,
          expected_date: expected,
          note: dto.note ?? null,
          total_amount: calculated.totalAmount,
          import_order_items: { create: calculated.lines },
        },
        include: importOrderDetailInclude,
      });

      return toImportOrderDetailResponse(row);
    });
  }

  update(id: string, dto: UpdateImportOrderDto): Promise<ImportOrderDetailResponse> {
    return this.mutate(id, async (tx, current) => {
      this.requireStatus(current, ['DRAFT'], 'edit');
      this.requireNoReceivedItems(current);
      const date = dto.orderDate !== undefined ? orderDate(dto.orderDate) : current.order_date;
      const expected =
        dto.expectedDate === undefined
          ? current.expected_date
          : dto.expectedDate === null
            ? null
            : orderDate(dto.expectedDate);

      validateExpectedDate(date, expected);
      const calculated = dto.items !== undefined ? calculateImportOrder(dto.items) : undefined;

      await this.requireActiveReferences(
        tx,
        dto.supplierId ?? current.supplier_id,
        calculated
          ? calculated.lines.map((line) => line.product_id)
          : current.import_order_items.map((line) => line.product_id),
      );

      return tx.import_orders.update({
        where: { id },
        data: {
          ...(dto.supplierId !== undefined ? { supplier_id: dto.supplierId } : {}),
          ...(dto.orderDate !== undefined ? { order_date: date } : {}),
          ...(dto.expectedDate !== undefined ? { expected_date: expected } : {}),
          ...(dto.note !== undefined ? { note: dto.note } : {}),
          ...(calculated
            ? {
                total_amount: calculated.totalAmount,
                import_order_items: { deleteMany: {}, create: calculated.lines },
              }
            : {}),
        },
        include: importOrderDetailInclude,
      });
    });
  }

  submit(id: string, dto: ImportOrderActionDto): Promise<ImportOrderDetailResponse> {
    return this.transition(id, 'DRAFT', 'SUBMITTED', dto);
  }

  approve(id: string, dto: ImportOrderActionDto): Promise<ImportOrderDetailResponse> {
    return this.transition(id, 'SUBMITTED', 'APPROVED', dto);
  }

  cancel(id: string, dto: CancelImportOrderDto): Promise<ImportOrderDetailResponse> {
    return this.mutate(id, async (tx, current) => {
      this.requireStatus(current, ['DRAFT', 'SUBMITTED', 'APPROVED'], 'cancel');
      this.requireNoReceivedItems(current);
      const receipts = await tx.product_receipts.count({
        where: { import_order_id: id, status: { not: 'CANCELLED' } },
      });

      if (receipts) {
        throw conflict(
          'IMPORT_ORDER_HAS_RECEIPTS',
          'Cancel outstanding receipt drafts before cancelling the order; posted receipts prevent cancellation',
        );
      }

      return tx.import_orders.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          note: [current.note, 'Cancellation reason: ' + dto.reason].filter(Boolean).join('\n'),
        },
        include: importOrderDetailInclude,
      });
    });
  }

  private transition(
    id: string,
    from: import_order_status,
    to: import_order_status,
    dto: ImportOrderActionDto,
  ) {
    return this.mutate(id, async (tx, current) => {
      this.requireStatus(current, [from], to === 'SUBMITTED' ? 'submit' : 'approve');
      this.requireNoReceivedItems(current);
      validateExpectedDate(current.order_date, current.expected_date);
      const calculated = calculateImportOrder(
        current.import_order_items.map((item) => ({
          productId: item.product_id,
          quantity: item.quantity.toString(),
          unitPrice: item.unit_price.toString(),
        })),
      );

      if (
        !current.total_amount.equals(calculated.totalAmount) ||
        current.import_order_items.some(
          (item, index) => !item.total_amount.equals(calculated.lines[index]!.total_amount),
        )
      ) {
        throw conflict(
          'IMPORT_ORDER_TOTAL_MISMATCH',
          'Stored order totals do not match the lines; correct the draft before proceeding',
        );
      }

      await this.requireActiveReferences(
        tx,
        current.supplier_id,
        calculated.lines.map((line) => line.product_id),
      );

      return tx.import_orders.update({
        where: { id },
        data: {
          status: to,
          ...(dto.note !== undefined ? { note: dto.note } : {}),
        },
        include: importOrderDetailInclude,
      });
    });
  }

  private async requireActiveReferences(
    tx: Transaction,
    supplierId: string,
    productIds: string[],
  ): Promise<void> {
    const supplier = await tx.suppliers.findUnique({
      where: { id: supplierId },
      select: { status: true },
    });

    if (!supplier) {
      throw notFound('SUPPLIER_NOT_FOUND', 'Supplier not found');
    }

    if (supplier.status !== 'ACTIVE') {
      throw conflict(
        'SUPPLIER_INACTIVE',
        'Supplier must be active before creating, editing, submitting or approving an order',
      );
    }

    const products = await tx.products.findMany({
      where: { id: { in: productIds } },
      select: { id: true, status: true },
    });
    const existing = new Map(products.map((product) => [product.id.toLowerCase(), product.status]));

    for (const id of productIds) {
      if (!existing.has(id.toLowerCase())) {
        throw notFound('PRODUCT_NOT_FOUND', 'One or more order products were not found');
      }

      if (existing.get(id.toLowerCase()) !== 'ACTIVE') {
        throw conflict('PRODUCT_INACTIVE', 'All order products must be active before proceeding');
      }
    }
  }

  private requireStatus(
    order: ImportOrderDetail,
    allowed: readonly import_order_status[],
    action: string,
  ): void {
    if (!allowed.includes(order.status)) {
      throw conflict(
        'IMPORT_ORDER_INVALID_STATUS',
        `Cannot ${action} an import order with status ${order.status}`,
      );
    }
  }

  private requireNoReceivedItems(order: ImportOrderDetail): void {
    if (order.import_order_items.some((item) => item.received_quantity.gt(0))) {
      throw conflict(
        'IMPORT_ORDER_ALREADY_RECEIVED',
        'Order has received quantities and cannot be changed',
      );
    }
  }

  private async findOrder(client: Transaction, id: string): Promise<ImportOrderDetail> {
    const row = await client.import_orders.findUnique({
      where: { id },
      include: importOrderDetailInclude,
    });

    if (!row) {
      throw notFound('IMPORT_ORDER_NOT_FOUND', 'Import order not found');
    }

    return row;
  }

  private mutate(
    id: string,
    operation: (tx: Transaction, current: ImportOrderDetail) => Promise<ImportOrderDetail>,
  ) {
    return this.write(async (tx) => {
      // Receipt posting must lock this same parent row before changing received
      // quantities. All draft edits/transitions serialize on this lock.
      await tx.$queryRaw`SELECT id FROM import_orders WHERE id = ${id}::uuid FOR UPDATE`;

      return toImportOrderDetailResponse(await operation(tx, await this.findOrder(tx, id)));
    });
  }

  private async write<T>(operation: (tx: Transaction) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (isPrismaError(error)) {
        if (error.code === 'P2002') {
          throw conflict(
            'IMPORT_ORDER_CONFLICT',
            'An order code or line already exists; reload and retry',
          );
        }

        if (error.code === 'P2025') {
          throw notFound('IMPORT_ORDER_NOT_FOUND', 'Import order no longer exists');
        }

        if (error.code === 'P2003') {
          throw conflict(
            'IMPORT_ORDER_REFERENCE_CHANGED',
            'Order references changed or receipt lines prevent editing; reload and retry',
          );
        }
      }

      if (isPrismaTransactionConflict(error)) {
        throw conflict(
          'IMPORT_ORDER_CONCURRENT_MODIFICATION',
          'Order changed concurrently; reload before retrying',
        );
      }

      throw error;
    }
  }
}
