import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { businessDate, calendarDate } from '../../../common/request-validation.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import {
  deliveryInclude,
  type DeliveryDetail,
} from '../../fulfillment/deliveries/delivery.response.js';
import { dateRange } from '../../sales/shared/sales-references.js';
import { lockSalesOrder } from '../../sales/shared/order-workflow.js';
import type { SalesOrderDetail } from '../../sales/sales-orders/sales-order.response.js';
import { orderPaymentSummary } from '../../sales/sales-orders/order-payment.js';
import { SalesDecimal as Decimal } from '../../sales/shared/sales-calculation.js';
import { CreateInvoiceDto, InvoicesQueryDto, UpdateInvoiceDto } from './invoice.dto.js';
import { allocateInvoice, sourceAmounts, type InvoiceSourceLine } from './invoice-calculation.js';
import {
  invoiceInclude,
  mapInvoice,
  mapInvoiceDetail,
  type InvoiceDetail,
} from './invoice.response.js';

type Tx = Prisma.TransactionClient;

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
  ) {}

  async list(query: InvoicesQueryDto) {
    const where: Prisma.invoicesWhereInput = {
      customer_id: query.customerId,
      sales_order_id: query.salesOrderId,
      delivery_id: query.deliveryId,
      status: query.status,
      invoice_date: dateRange(query.fromDate, query.toDate),
    };
    const [rows, total] = await Promise.all([
      this.prisma.invoices.findMany({
        where,
        orderBy: [{ invoice_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.invoices.count({ where }),
    ]);

    return paginate(rows.map(mapInvoice), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapInvoiceDetail(await this.find(this.prisma, id));
  }

  create(deliveryId: string, dto: CreateInvoiceDto) {
    return this.writes.run(async (tx) => {
      const initial = await this.delivery(tx, deliveryId);
      const order = await lockSalesOrder(tx, initial.sales_order_id);

      await tx.$queryRaw`SELECT id FROM deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`;
      const delivery = await this.delivery(tx, deliveryId);

      this.ready(delivery);
      this.dates(calendarDate(dto.invoiceDate), calendarDate(dto.dueDate), delivery);

      if (
        await tx.invoices.findFirst({ where: { delivery_id: deliveryId, status: { not: 'VOID' } } })
      ) {
        throw conflict('INVOICE_ALREADY_EXISTS', 'This delivery already has a non-void invoice');
      }

      const sources = this.sources(order);

      this.orderTotals(order, sources);
      const previous = await this.previous(tx, order.id);
      const calculated = allocateInvoice(
        sources,
        delivery.delivery_items.map((item) => ({
          id: item.id,
          saleOrderItemId: item.sale_order_item_id,
          quantity: item.quantity,
        })),
        previous.map((item) => ({
          saleOrderItemId: item.delivery_items.sale_order_item_id,
          quantity: item.quantity,
          discountAmount: item.discount_amount,
          taxAmount: item.tax_amount,
          totalAmount: item.total_amount,
        })),
      );

      return mapInvoiceDetail(
        await tx.invoices.create({
          data: {
            code: 'INV-' + randomBytes(12).toString('hex').toUpperCase(),
            delivery_id: deliveryId,
            sales_order_id: order.id,
            customer_id: order.customer_id,
            invoice_date: calendarDate(dto.invoiceDate),
            due_date: calendarDate(dto.dueDate),
            ...calculated.totals,
            invoice_items: { create: calculated.lines },
          },
          include: invoiceInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateInvoiceDto) {
    return this.mutate(id, async (tx, row, delivery) => {
      this.draft(row);
      this.ready(delivery);
      const date = dto.invoiceDate ? calendarDate(dto.invoiceDate) : row.invoice_date;
      const due = dto.dueDate ? calendarDate(dto.dueDate) : row.due_date;

      this.dates(date, due, delivery);

      return mapInvoiceDetail(
        await tx.invoices.update({
          where: { id },
          data: { invoice_date: date, due_date: due },
          include: invoiceInclude,
        }),
      );
    });
  }

  issue(id: string) {
    return this.mutate(id, async (tx, row, delivery, order) => {
      this.draft(row);
      this.ready(delivery);
      this.dates(row.invoice_date, row.due_date, delivery);

      if (row.invoice_date > businessDate()) {
        throw badRequest('INVOICE_FUTURE_DATE', 'A future-dated invoice cannot be issued');
      }

      await this.validate(tx, row, delivery, order);
      const updated = await tx.invoices.update({
        where: { id },
        data: { status: 'ISSUED' },
        include: invoiceInclude,
      });

      await this.paymentStatus(tx, order);

      return mapInvoiceDetail(updated);
    });
  }

  void(id: string, reason: string) {
    return this.mutate(id, async (tx, row, _delivery, order) => {
      if (row.status === 'VOID') {
        throw conflict('INVOICE_INVALID_STATUS', 'The invoice is already void');
      }

      const allocations = await tx.payment_allocations.count({
        where: { invoice_id: id, amount: { gt: 0 }, payments: { status: { not: 'CANCELLED' } } },
      });

      if (row.paid_amount.gt(0) || allocations) {
        throw conflict(
          'INVOICE_HAS_PAYMENTS',
          'Cancel or reverse every allocated payment before voiding the invoice',
        );
      }

      const updated = await tx.invoices.update({
        where: { id },
        data: { status: 'VOID', void_reason: reason },
        include: invoiceInclude,
      });

      await this.paymentStatus(tx, order);

      return mapInvoiceDetail(updated);
    });
  }

  private sources(order: SalesOrderDetail): InvoiceSourceLine[] {
    return order.sale_order_items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      quantity: item.quantity,
      unitPrice: item.unit_price,
      discountAmount: item.discount_amount,
      totalAmount: item.total_amount,
    }));
  }

  private orderTotals(order: SalesOrderDetail, sources: InvoiceSourceLine[]) {
    const totals = sources.reduce(
      (sum, item) => {
        const amounts = sourceAmounts(item);

        return {
          base: sum.base.plus(amounts.base),
          discount: sum.discount.plus(amounts.discount),
          tax: sum.tax.plus(amounts.tax),
          total: sum.total.plus(item.totalAmount),
        };
      },
      {
        base: new Decimal(0),
        discount: new Decimal(0),
        tax: new Decimal(0),
        total: new Decimal(0),
      },
    );

    if (
      !sources.length ||
      !totals.base.eq(order.subtotal) ||
      !totals.discount.eq(order.discount_amount) ||
      !totals.tax.eq(order.tax_amount) ||
      !totals.total.eq(order.total_amount)
    ) {
      throw conflict(
        'INVOICE_SOURCE_MISMATCH',
        'Sales order header and line snapshots do not reconcile',
      );
    }
  }

  private async validate(
    tx: Tx,
    row: InvoiceDetail,
    delivery: DeliveryDetail,
    order: SalesOrderDetail,
  ) {
    if (
      row.customer_id !== order.customer_id ||
      row.sales_order_id !== delivery.sales_order_id ||
      row.invoice_items.length !== delivery.delivery_items.length
    ) {
      throw conflict(
        'INVOICE_SOURCE_MISMATCH',
        'Invoice references no longer match the delivered batch',
      );
    }

    const sources = this.sources(order);

    this.orderTotals(order, sources);
    let base = new Decimal(0);
    let discount = new Decimal(0);
    let tax = new Decimal(0);
    let total = new Decimal(0);
    const seen = new Set<string>();

    for (const item of row.invoice_items) {
      const delivered = delivery.delivery_items.find((line) => line.id === item.delivery_item_id);
      const source = sources.find((line) => line.id === delivered?.sale_order_item_id);

      if (
        !delivered ||
        !source ||
        seen.has(item.delivery_item_id) ||
        item.product_id !== source.productId ||
        !item.quantity.eq(delivered.quantity) ||
        !item.unit_price.eq(source.unitPrice)
      ) {
        throw conflict(
          'INVOICE_SOURCE_MISMATCH',
          'Invoice items must match the original delivery and order prices',
        );
      }

      seen.add(item.delivery_item_id);
      const net = new Decimal(item.total_amount).minus(item.tax_amount);

      if ([net, item.discount_amount, item.tax_amount].some((amount) => amount.lt(0))) {
        throw conflict('INVOICE_AMOUNT_MISMATCH', 'Invoice line amounts must be non-negative');
      }

      base = base.plus(net).plus(item.discount_amount);
      discount = discount.plus(item.discount_amount);
      tax = tax.plus(item.tax_amount);
      total = total.plus(item.total_amount);
    }

    if (
      !base.eq(row.subtotal) ||
      !discount.eq(row.discount_amount) ||
      !tax.eq(row.tax_amount) ||
      !total.eq(row.total_amount) ||
      row.paid_amount.gt(row.total_amount)
    ) {
      throw conflict('INVOICE_AMOUNT_MISMATCH', 'Invoice header and line totals do not reconcile');
    }

    const allocated = await this.previous(tx, order.id);

    for (const source of sources) {
      const lines = allocated.filter(
        (item) => item.delivery_items.sale_order_item_id === source.id,
      );
      const quantity = lines.reduce((sum, item) => sum.plus(item.quantity), new Decimal(0));
      const amounts = sourceAmounts(source);
      const used = lines.reduce(
        (sum, item) => ({
          net: sum.net.plus(item.total_amount).minus(item.tax_amount),
          discount: sum.discount.plus(item.discount_amount),
          tax: sum.tax.plus(item.tax_amount),
        }),
        { net: new Decimal(0), discount: new Decimal(0), tax: new Decimal(0) },
      );

      if (
        quantity.gt(source.quantity) ||
        (['net', 'discount', 'tax'] as const).some(
          (key) =>
            used[key].gt(amounts[key]) ||
            (quantity.eq(source.quantity) && !used[key].eq(amounts[key])),
        )
      ) {
        throw conflict(
          'INVOICE_AMOUNT_EXCEEDED',
          'Active invoices exceed or fail to reconcile with the original order line',
        );
      }
    }
  }

  private previous(tx: Tx, orderId: string) {
    return tx.invoice_items.findMany({
      where: { invoices: { sales_order_id: orderId, status: { not: 'VOID' } } },
      include: { delivery_items: true },
    });
  }

  private async paymentStatus(tx: Tx, order: SalesOrderDetail) {
    const summary = await orderPaymentSummary(tx, order);

    await tx.sales_orders.update({
      where: { id: order.id },
      data: { payment_status: summary.paymentStatus },
    });
  }

  private draft(row: InvoiceDetail) {
    if (row.status !== 'DRAFT') {
      throw conflict('INVOICE_INVALID_STATUS', 'Only a DRAFT invoice may be edited or issued');
    }
  }

  private ready(row: DeliveryDetail) {
    if (row.status !== 'DELIVERED' || !row.delivered_at) {
      throw conflict(
        'INVOICE_DELIVERY_NOT_READY',
        'Invoices require a successfully delivered batch',
      );
    }
  }

  private dates(date: Date, due: Date, delivery: DeliveryDetail) {
    if (due < date || (delivery.delivered_at && date < businessDate(delivery.delivered_at))) {
      throw badRequest(
        'INVOICE_INVALID_DATES',
        'Invoice date cannot precede handover and due date cannot precede invoice date',
      );
    }
  }

  private async find(tx: Tx, id: string) {
    const row = await tx.invoices.findUnique({ where: { id }, include: invoiceInclude });

    if (!row) {
      throw notFound('INVOICE_NOT_FOUND', 'Invoice not found');
    }

    return row;
  }

  private async delivery(tx: Tx, id: string) {
    const row = await tx.deliveries.findUnique({ where: { id }, include: deliveryInclude });

    if (!row) {
      throw notFound('DELIVERY_NOT_FOUND', 'Delivery not found');
    }

    return row;
  }

  private mutate<T>(
    id: string,
    operation: (
      tx: Tx,
      row: InvoiceDetail,
      delivery: DeliveryDetail,
      order: SalesOrderDetail,
    ) => Promise<T>,
  ) {
    return this.writes.run(async (tx) => {
      const initial = await this.find(tx, id);
      const order = await lockSalesOrder(tx, initial.sales_order_id);
      const deliveryId = initial.delivery_id;

      await tx.$queryRaw`SELECT id FROM deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id}::uuid FOR UPDATE`;

      return operation(tx, await this.find(tx, id), await this.delivery(tx, deliveryId), order);
    });
  }
}
