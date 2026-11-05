import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { calendarDate } from '../../../common/request-validation.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import { OrderStockService } from '../../inventory/stock-reservations/order-stock.service.js';
import { mapReservation } from '../../inventory/stock-reservations/stock-reservation.response.js';
import { quotationInclude } from '../quotations/quotation.response.js';
import { calculateSales } from '../shared/sales-calculation.js';
import { SalesPricingService } from '../shared/sales-pricing.service.js';
import {
  activeCustomer,
  activeProducts,
  dateRange,
  lockSalesParents,
  shippingAddress,
  validRequest,
  type SalesTx,
} from '../shared/sales-references.js';
import {
  findSalesOrder,
  fulfillableStatuses,
  lockSalesOrder,
  requireOrderStatus,
} from '../shared/order-workflow.js';
import {
  CreateSalesOrderDto,
  SalesOrdersQueryDto,
  UpdateSalesOrderDto,
} from './sales-order.dto.js';
import {
  mapSalesOrder,
  mapSalesOrderDetail,
  salesOrderInclude,
  type SalesOrderDetail,
} from './sales-order.response.js';
import { orderPaymentSummary } from './order-payment.js';

@Injectable()
export class SalesOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
    private readonly pricing: SalesPricingService,
    private readonly stock: OrderStockService,
  ) {}

  async list(query: SalesOrdersQueryDto) {
    const where: Prisma.sales_ordersWhereInput = {
      customer_id: query.customerId,
      request_id: query.requestId,
      status: query.status,
      payment_status: query.paymentStatus,
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
      order_date: dateRange(query.fromDate, query.toDate),
    };
    const [rows, total] = await Promise.all([
      this.prisma.sales_orders.findMany({
        where,
        orderBy: [{ order_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.sales_orders.count({ where }),
    ]);

    return paginate(rows.map(mapSalesOrder), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapSalesOrderDetail(await findSalesOrder(this.prisma, id));
  }

  create(dto: CreateSalesOrderDto, actorId: string) {
    return this.writes.run(async (tx) => {
      await this.lockParents(tx, dto.requestId, dto.quotationId);
      const document = await this.document(tx, dto);

      return mapSalesOrderDetail(
        await tx.sales_orders.create({
          data: {
            code: 'SO-' + randomBytes(12).toString('hex').toUpperCase(),
            created_by: actorId,
            ...document.header,
            sale_order_items: { create: document.lines },
          },
          include: salesOrderInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateSalesOrderDto) {
    return this.writes.run(async (tx) => {
      const initial = await findSalesOrder(tx, id);
      const quoteId = dto.quotationId === undefined ? initial.quotation_id : dto.quotationId;
      const requestId = dto.requestId === undefined ? initial.request_id : dto.requestId;

      await this.lockParents(tx, requestId, quoteId, initial);
      const current = await lockSalesOrder(tx, id);

      requireOrderStatus(current, ['DRAFT']);

      if (
        (await tx.deliveries.count({ where: { sales_order_id: id } })) ||
        (await tx.stock_reservations.count({ where: { sale_order_items: { sales_order_id: id } } }))
      ) {
        throw conflict(
          'SALES_ORDER_HAS_DOCUMENTS',
          'A draft with delivery or reservation history cannot be edited',
        );
      }

      const merged: CreateSalesOrderDto = {
        customerId: dto.customerId ?? current.customer_id,
        requestId,
        quotationId: quoteId,
        shippingAddressId: dto.shippingAddressId ?? current.shipping_address_id,
        orderDate: dto.orderDate ?? current.order_date.toISOString().slice(0, 10),
        paymentDueDate:
          dto.paymentDueDate === undefined
            ? (current.payment_due_date?.toISOString().slice(0, 10) ?? null)
            : dto.paymentDueDate,
        note: dto.note === undefined ? current.note : dto.note,
        items:
          dto.items ??
          current.sale_order_items.map((item) => ({
            productId: item.product_id,
            quantity: item.quantity.toString(),
            unitPrice: item.unit_price.toString(),
            discountPercent: item.discount_percent.toString(),
            taxPercent: item.tax_percent.toString(),
          })),
      };
      const document = await this.document(tx, merged);
      // Avoid replacing line IDs when a header-only edit leaves the snapshot intact.
      const replaceItems = dto.items !== undefined || dto.quotationId !== undefined;

      return mapSalesOrderDetail(
        await tx.sales_orders.update({
          where: { id },
          data: {
            ...document.header,
            ...(replaceItems
              ? { sale_order_items: { deleteMany: {}, create: document.lines } }
              : {}),
          },
          include: salesOrderInclude,
        }),
      );
    });
  }

  async stockCheck(id: string) {
    return this.stock.check(this.prisma, await findSalesOrder(this.prisma, id));
  }

  confirm(id: string, strategy: 'FULL_ONLY' | 'PARTIAL', actorId: string) {
    return this.writes.run(async (tx) => {
      const order = await lockSalesOrder(tx, id);

      requireOrderStatus(order, ['DRAFT']);
      await this.references(tx, order);

      if (
        order.sale_order_items.some(
          (item) => !item.delivered_quantity.isZero() || item.stock_reservations.length,
        )
      ) {
        throw conflict(
          'SALES_ORDER_STOCK_MISMATCH',
          'A draft must not already have deliveries or active reservations',
        );
      }

      const allocation = await this.stock.allocate(tx, order, strategy, actorId);
      const updated = await tx.sales_orders.update({
        where: { id },
        data: { status: 'CONFIRMED' },
        include: salesOrderInclude,
      });

      return {
        order: mapSalesOrderDetail(updated),
        reservations: allocation.reservations.map(mapReservation),
        shortages: allocation.shortages,
      };
    });
  }

  allocate(id: string, actorId: string) {
    return this.writes.run(async (tx) => {
      const order = await lockSalesOrder(tx, id);

      requireOrderStatus(order, fulfillableStatuses);
      await this.references(tx, order);
      const allocation = await this.stock.allocate(tx, order, 'PARTIAL', actorId);

      return {
        order: mapSalesOrderDetail(await findSalesOrder(tx, id)),
        reservations: allocation.reservations.map(mapReservation),
        shortages: allocation.shortages,
      };
    });
  }

  cancel(id: string, reason: string, actorId: string) {
    return this.writes.run(async (tx) => {
      const order = await lockSalesOrder(tx, id);

      requireOrderStatus(order, ['DRAFT', 'CONFIRMED', 'PROCESSING']);

      if (
        order.sale_order_items.some((item) => item.delivered_quantity.gt(0)) ||
        (await tx.deliveries.count({ where: { sales_order_id: id, status: { not: 'CANCELLED' } } }))
      ) {
        throw conflict(
          'SALES_ORDER_HAS_DELIVERIES',
          'Cancel unshipped deliveries first; an order with shipped stock cannot be cancelled',
        );
      }

      if (await tx.invoices.count({ where: { sales_order_id: id, status: { not: 'VOID' } } })) {
        throw conflict(
          'SALES_ORDER_HAS_INVOICES',
          'An order with active invoices cannot be cancelled',
        );
      }

      const released = [];
      const active = order.sale_order_items
        .flatMap((item) =>
          item.stock_reservations.map((row) => ({ row, productId: item.product_id })),
        )
        .sort(
          (a, b) =>
            a.row.warehouse_id.localeCompare(b.row.warehouse_id) ||
            a.productId.localeCompare(b.productId),
        );

      for (const { row, productId } of active) {
        await this.stock.lockStock(tx, row.warehouse_id, [productId]);
        released.push(
          mapReservation(await this.stock.releaseReservation(tx, row, productId, reason, actorId)),
        );
      }

      const updated = await tx.sales_orders.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          note: [order.note, 'Cancellation reason: ' + reason].filter(Boolean).join('\n'),
        },
        include: salesOrderInclude,
      });

      return { order: mapSalesOrderDetail(updated), releasedReservations: released };
    });
  }

  complete(id: string) {
    return this.writes.run(async (tx) => {
      const order = await lockSalesOrder(tx, id);

      requireOrderStatus(order, ['DELIVERED']);

      if (
        order.sale_order_items.some(
          (item) => !item.delivered_quantity.eq(item.quantity) || item.stock_reservations.length,
        )
      ) {
        throw conflict(
          'SALES_ORDER_NOT_FULFILLED',
          'Every item must be fully delivered with no active reservations',
        );
      }

      if (
        await tx.deliveries.count({
          where: { sales_order_id: id, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
        })
      ) {
        throw conflict(
          'SALES_ORDER_PENDING_DELIVERIES',
          'Resolve every outstanding or failed delivery before completing the order',
        );
      }

      const summary = await orderPaymentSummary(tx, order);

      if (summary.unbilledAmount !== '0.0000' || summary.outstandingAmount !== '0.0000') {
        throw conflict(
          'SALES_ORDER_NOT_PAID',
          'The order must be fully invoiced and paid before completion',
        );
      }

      return mapSalesOrderDetail(
        await tx.sales_orders.update({
          where: { id },
          data: { status: 'COMPLETED', payment_status: summary.paymentStatus },
          include: salesOrderInclude,
        }),
      );
    });
  }

  async paymentSummary(id: string) {
    return orderPaymentSummary(this.prisma, await findSalesOrder(this.prisma, id));
  }

  private async lockParents(
    tx: SalesTx,
    requestId: string | null | undefined,
    quotationId: string | null | undefined,
    current?: SalesOrderDetail,
  ) {
    const quotation = quotationId
      ? await tx.quotations.findUnique({
          where: { id: quotationId },
          select: { sale_request_id: true },
        })
      : null;

    await lockSalesParents(
      tx,
      [requestId, quotation?.sale_request_id, current?.request_id],
      [quotationId, current?.quotation_id],
    );
  }

  private async document(tx: SalesTx, dto: CreateSalesOrderDto) {
    if (dto.paymentDueDate && dto.paymentDueDate < dto.orderDate) {
      throw badRequest('SALES_ORDER_INVALID_DATES', 'paymentDueDate must be on or after orderDate');
    }

    await activeCustomer(tx, dto.customerId);
    await shippingAddress(tx, dto.shippingAddressId, dto.customerId);
    let requestId = dto.requestId;
    let calculated;

    if (dto.quotationId) {
      const quote = await tx.quotations.findUnique({
        where: { id: dto.quotationId },
        include: quotationInclude,
      });

      if (!quote) {
        throw notFound('QUOTATION_NOT_FOUND', 'Quotation not found');
      }

      if (quote.status !== 'ACCEPTED') {
        throw conflict(
          'QUOTATION_NOT_ACCEPTED',
          'Only an ACCEPTED quotation can be used for a sales order',
        );
      }

      if (quote.customer_id !== dto.customerId.toLowerCase()) {
        throw badRequest(
          'QUOTATION_CUSTOMER_MISMATCH',
          'The quotation must belong to the selected customer',
        );
      }

      if (requestId && quote.sale_request_id && requestId.toLowerCase() !== quote.sale_request_id) {
        throw badRequest(
          'QUOTATION_REQUEST_MISMATCH',
          'requestId must match the quotation sale request',
        );
      }

      requestId = quote.sale_request_id ?? requestId;
      // Client items are ignored when creating or editing an order linked to a quotation.
      calculated = {
        lines: quote.quotation_items.map(
          ({
            product_id,
            quantity,
            unit_price,
            discount_percent,
            discount_amount,
            tax_percent,
            total_amount,
          }) => ({
            product_id,
            quantity,
            unit_price,
            discount_percent,
            discount_amount,
            tax_percent,
            total_amount,
          }),
        ),
        totals: {
          subtotal: quote.subtotal,
          discount_amount: quote.discount_amount,
          tax_amount: quote.tax_amount,
          total_amount: quote.total_amount,
        },
      };

      if (!calculated.lines.length) {
        throw conflict('QUOTATION_ITEMS_REQUIRED', 'The accepted quotation has no priced items');
      }
    } else {
      if (!dto.items?.length) {
        throw badRequest(
          'SALES_ORDER_ITEMS_REQUIRED',
          'Supply items when creating an order without a quotation',
        );
      }

      calculated = await this.pricing.calculate(
        tx,
        dto.customerId,
        dto.items,
        calendarDate(dto.orderDate),
      );
    }

    await validRequest(tx, requestId, dto.customerId);
    await activeProducts(
      tx,
      calculated.lines.map((item) => item.product_id),
    );

    return {
      header: {
        customer_id: dto.customerId,
        request_id: requestId ?? null,
        quotation_id: dto.quotationId ?? null,
        shipping_address_id: dto.shippingAddressId,
        order_date: calendarDate(dto.orderDate),
        payment_due_date: dto.paymentDueDate ? calendarDate(dto.paymentDueDate) : null,
        note: dto.note ?? null,
        ...calculated.totals,
      },
      lines: calculated.lines,
    };
  }

  private async references(tx: SalesTx, order: SalesOrderDetail) {
    await activeCustomer(tx, order.customer_id);
    await shippingAddress(tx, order.shipping_address_id, order.customer_id);
    await validRequest(tx, order.request_id, order.customer_id);
    await activeProducts(
      tx,
      order.sale_order_items.map((item) => item.product_id),
    );
    const calculated = calculateSales(
      order.sale_order_items.map((item) => ({
        productId: item.product_id,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        discountPercent: item.discount_percent,
        taxPercent: item.tax_percent,
      })),
    );

    if (
      Object.entries(calculated.totals).some(
        ([key, value]) => !value.eq(order[key as keyof typeof calculated.totals]),
      )
    ) {
      throw conflict(
        'SALES_ORDER_TOTAL_MISMATCH',
        'Stored order totals do not match the priced items',
      );
    }
  }
}
