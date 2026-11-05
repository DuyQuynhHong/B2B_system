import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { quotation_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { businessDate, calendarDate } from '../../../common/request-validation.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaWriteService } from '../../../database/prisma-write.service.js';
import { SalesPricingService } from '../shared/sales-pricing.service.js';
import {
  activeCustomer,
  activeProducts,
  lockSalesParents,
  validRequest,
  type SalesTx,
} from '../shared/sales-references.js';
import { CreateQuotationDto, QuotationsQueryDto, UpdateQuotationDto } from './quotation.dto.js';
import {
  mapQuotation,
  mapQuotationDetail,
  quotationInclude,
  type QuotationDetail,
} from './quotation.response.js';

@Injectable()
export class QuotationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
    private readonly pricing: SalesPricingService,
  ) {}

  async list(query: QuotationsQueryDto) {
    const where = {
      customer_id: query.customerId,
      sale_request_id: query.saleRequestId,
      status: query.status,
      ...(query.validOn
        ? {
            valid_from: { lte: calendarDate(query.validOn) },
            valid_until: { gte: calendarDate(query.validOn) },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.quotations.findMany({
        where,
        orderBy: [{ valid_from: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.quotations.count({ where }),
    ]);

    return paginate(rows.map(mapQuotation), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapQuotationDetail(await this.find(this.prisma, id));
  }

  create(dto: CreateQuotationDto, actorId: string) {
    return this.writes.run(async (tx) => {
      this.validateDates(dto.validFrom, dto.validUntil);
      await lockSalesParents(tx, [dto.saleRequestId]);
      await activeCustomer(tx, dto.customerId);
      await validRequest(tx, dto.saleRequestId, dto.customerId);
      const calculated = await this.pricing.calculate(
        tx,
        dto.customerId,
        dto.items,
        calendarDate(dto.validFrom),
      );

      return mapQuotationDetail(
        await tx.quotations.create({
          data: {
            code: 'QT-' + randomBytes(12).toString('hex').toUpperCase(),
            customer_id: dto.customerId,
            sale_request_id: dto.saleRequestId,
            created_by: actorId,
            valid_from: calendarDate(dto.validFrom),
            valid_until: calendarDate(dto.validUntil),
            note: dto.note,
            ...calculated.totals,
            quotation_items: { create: calculated.lines },
          },
          include: quotationInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateQuotationDto) {
    return this.mutate(id, async (tx, current) => {
      this.requireStatus(current, ['DRAFT']);
      const from = dto.validFrom ?? current.valid_from.toISOString().slice(0, 10);
      const until = dto.validUntil ?? current.valid_until.toISOString().slice(0, 10);

      this.validateDates(from, until);
      await this.references(tx, current);
      const items =
        dto.items ??
        current.quotation_items.map((item) => ({
          productId: item.product_id,
          quantity: item.quantity.toString(),
          discountPercent: item.discount_percent.toString(),
          taxPercent: item.tax_percent.toString(),
        }));
      const calculated =
        dto.items || dto.validFrom !== undefined
          ? await this.pricing.calculate(tx, current.customer_id, items, calendarDate(from))
          : undefined;

      return tx.quotations.update({
        where: { id },
        data: {
          valid_from: calendarDate(from),
          valid_until: calendarDate(until),
          ...(dto.note !== undefined ? { note: dto.note } : {}),
          ...(calculated
            ? {
                ...calculated.totals,
                quotation_items: { deleteMany: {}, create: calculated.lines },
              }
            : {}),
        },
        include: quotationInclude,
      });
    });
  }

  send(id: string) {
    return this.mutate(id, async (tx, row) => {
      this.requireStatus(row, ['DRAFT']);
      await this.references(tx, row);

      if (row.valid_until < businessDate()) {
        throw conflict('QUOTATION_EXPIRED', 'An expired quotation cannot be sent');
      }

      if (row.sale_request_id) {
        await tx.sale_requests.update({
          where: { id: row.sale_request_id },
          data: { status: 'QUOTED' },
        });
      }

      return tx.quotations.update({
        where: { id },
        data: { status: 'SENT' },
        include: quotationInclude,
      });
    });
  }

  accept(id: string) {
    return this.mutate(id, async (tx, row) => {
      this.requireStatus(row, ['SENT']);
      await this.references(tx, row);

      if (row.valid_until < businessDate() || row.valid_from > businessDate()) {
        throw conflict(
          'QUOTATION_OUTSIDE_VALIDITY',
          'The quotation is not within its validity period',
        );
      }

      return tx.quotations.update({
        where: { id },
        data: { status: 'ACCEPTED' },
        include: quotationInclude,
      });
    });
  }

  reject(id: string, reason: string) {
    return this.mutate(id, async (tx, row) => {
      this.requireStatus(row, ['SENT']);

      return tx.quotations.update({
        where: { id },
        data: { status: 'REJECTED', rejection_reason: reason },
        include: quotationInclude,
      });
    });
  }

  cancel(id: string, reason: string) {
    return this.mutate(id, async (tx, row) => {
      this.requireStatus(row, ['DRAFT', 'SENT']);

      if (await tx.sales_orders.count({ where: { quotation_id: id } })) {
        throw conflict(
          'QUOTATION_HAS_ORDERS',
          'A quotation used by a sales order cannot be cancelled',
        );
      }

      return tx.quotations.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          note: [row.note, 'Cancellation reason: ' + reason].filter(Boolean).join('\n'),
        },
        include: quotationInclude,
      });
    });
  }

  private validateDates(from: string, until: string) {
    if (from > until) {
      throw badRequest('QUOTATION_INVALID_DATES', 'validUntil must be on or after validFrom');
    }
  }

  private requireStatus(row: QuotationDetail, allowed: quotation_status[]) {
    if (!allowed.includes(row.status)) {
      throw conflict(
        'QUOTATION_INVALID_STATUS',
        `This operation is not allowed for a ${row.status} quotation`,
      );
    }
  }

  private async references(tx: SalesTx, row: QuotationDetail) {
    await activeCustomer(tx, row.customer_id);
    await validRequest(tx, row.sale_request_id, row.customer_id);
    await activeProducts(
      tx,
      row.quotation_items.map((item) => item.product_id),
    );
  }

  private async find(tx: SalesTx, id: string) {
    const row = await tx.quotations.findUnique({ where: { id }, include: quotationInclude });

    if (!row) {
      throw notFound('QUOTATION_NOT_FOUND', 'Quotation not found');
    }

    return row;
  }

  private mutate(
    id: string,
    operation: (tx: SalesTx, row: QuotationDetail) => Promise<QuotationDetail>,
  ) {
    return this.writes.run(async (tx) => {
      const initial = await this.find(tx, id);

      await lockSalesParents(tx, [initial.sale_request_id], [id]);

      return mapQuotationDetail(await operation(tx, await this.find(tx, id)));
    });
  }
}
