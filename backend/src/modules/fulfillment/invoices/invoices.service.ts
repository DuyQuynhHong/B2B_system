import { Injectable, StreamableFile } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { allow, decimal, object, text } from '../../retail/retail.validation.js';
import * as Dto from './invoices.dto.js';
import * as Queries from './invoices.query.dto.js';

@Injectable()
export class InvoicesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
  ) {}

  exportInvoices(principal: Principal, query: Queries.InvoiceQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        const { paymentMethod, fulfillmentType, ...filters } = query;
        const extra = {
          AND: [
            fulfillmentType ? { orders: { fulfillmentType } } : {},
            paymentMethod ? { orders: { payments: { some: { method: paymentMethod } } } } : {},
          ],
        };

        return this.core.csv(
          'Invoice',
          (await this.core.list('Invoice', principal, filters, extra, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listInvoices(principal: Principal, query: Queries.InvoiceQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, query } = context;

        const { paymentMethod, fulfillmentType, ...filters } = query;
        const extra = {
          AND: [
            fulfillmentType ? { orders: { fulfillmentType } } : {},
            paymentMethod ? { orders: { payments: { some: { method: paymentMethod } } } } : {},
          ],
        };

        return this.core.list('Invoice', principal, filters, extra, transaction);
      },
    );
  }

  createOrderInvoice(principal: Principal, orderId: string, body: Dto.CreateOrderInvoiceDto) {
    return this.transactions.run(
      principal,
      { params: { orderId }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'invoices.createOrderInvoice', resource: 'Invoice', model: 'Invoice' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;

        allow(body, []);
        const order = await this.core.get('Order', params.orderId!, principal, transaction);

        this.core.assertState(order, [
          'CONFIRMED',
          'PACKING',
          'READY_TO_DELIVER',
          'DELIVERING',
          'COMPLETED',
        ]);
        const previous = await transaction.invoice.findFirst({
          where: { businessId: principal.businessId, orderId: params.orderId! },
        });

        if (previous) {
          return previous;
        }

        const business = await transaction.business.findUniqueOrThrow({
          where: { id: principal.businessId },
        });
        const customer = order.customerId
          ? await this.core.get('Customer', text(order, 'customerId'), principal, transaction)
          : { name: 'Retail customer' };
        const settings = await transaction.businessSetting.findUniqueOrThrow({
          where: { businessId: principal.businessId },
        });
        const items = await transaction.orderItem.findMany({
          where: { businessId: principal.businessId, orderId: params.orderId! },
        });
        const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

        return transaction.invoice.create({
          data: {
            businessId: principal.businessId,
            orderId: params.orderId!,
            invoiceNo: `${settings.invoicePrefix}_${randomUUID().slice(0, 8).toUpperCase()}`,
            invoiceDate: new Date(),
            subtotal: decimal(order.subtotal),
            discountAmount: decimal(order.discountAmount).plus(
              decimal(order.promotionDiscountAmount),
            ),
            taxAmount: decimal(order.taxAmount),
            totalAmount: decimal(order.totalAmount),
            shippingFee: decimal(order.shippingFee),
            sellerSnapshot: json(business),
            buyerSnapshot: json(customer),
            itemsSnapshot: json(items),
          },
        });
      },
    );
  }

  cancelInvoice(principal: Principal, id: string, body: Dto.CancelInvoiceDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'invoices.cancelInvoice', resource: 'Invoice', model: 'Invoice' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const invoice = await this.core.get('Invoice', id, principal, transaction);

        allow(body, ['reason']);

        if (invoice.status === 'CANCELLED') {
          return invoice;
        }

        return transaction.invoice.update({
          where: { id },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
        });
      },
    );
  }

  issueInvoice(principal: Principal, id: string, body: Dto.IssueInvoiceDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FULFILLMENT',
        audit: { action: 'invoices.issueInvoice', resource: 'Invoice', model: 'Invoice' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const invoice = await this.core.get('Invoice', id, principal, transaction);

        allow(body, []);

        if (invoice.status === 'ISSUED') {
          return invoice;
        }

        this.core.assertState(invoice, ['DRAFT']);
        const order = await this.core.get(
          'Order',
          text(invoice, 'orderId'),
          principal,
          transaction,
        );

        this.core.assertState(order, ['COMPLETED']);

        return transaction.invoice.update({
          where: { id },
          data: { status: 'ISSUED', issuedAt: new Date() },
        });
      },
    );
  }

  printInvoice(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const invoice = await this.core.get('Invoice', id, principal, transaction);
        const escape = (value: unknown) =>
          String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;');
        const items = Array.isArray(invoice.itemsSnapshot) ? (invoice.itemsSnapshot as Row[]) : [];
        const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><title>${escape(invoice.invoiceNo)}</title><style>body{font:16px Arial;margin:40px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #aaa;padding:8px;text-align:left}</style><h1>${escape(invoice.invoiceNo)}</h1><p>${escape(object(invoice.sellerSnapshot).name)} — ${escape(object(invoice.buyerSnapshot).name)}</p><table><tr><th>Hàng hóa</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr>${items.map((item) => `<tr><td>${escape(item.itemName)}</td><td>${escape(item.quantity)}</td><td>${escape(item.unitPrice)}</td><td>${escape(item.lineTotal)}</td></tr>`).join('')}</table><p>Giảm giá: ${escape(invoice.discountAmount)}</p><p>Thuế: ${escape(invoice.taxAmount)}</p><strong>Tổng: ${escape(invoice.totalAmount)}</strong></html>`;

        return new StreamableFile(Buffer.from(html), {
          type: 'text/html; charset=utf-8',
          disposition: `inline; filename="invoice-${id}.html"`,
        });
      },
    );
  }

  getInvoice(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FULFILLMENT' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const invoice = await this.core.get('Invoice', id, principal, transaction);

        return invoice;
      },
    );
  }
}
