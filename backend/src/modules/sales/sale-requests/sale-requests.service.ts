import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma, type sale_request_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { isPrismaError, isPrismaTransactionConflict } from '../../../common/prisma-errors.js';
import { calendarDate } from '../../../common/request-validation.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  ApproveSaleRequestDto,
  CreateSaleRequestDto,
  SaleRequestItemDto,
  SaleRequestReasonDto,
  SaleRequestsQueryDto,
  UpdateSaleRequestDto,
} from './sale-request.dto.js';
import {
  mapSaleRequest,
  mapSaleRequestDetail,
  requestDetailInclude,
  requestInclude,
  type SaleRequestDetail,
} from './sale-request.response.js';

type Tx = Prisma.TransactionClient;
type RequestTransition = 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

@Injectable()
export class SaleRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: SaleRequestsQueryDto) {
    if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
      throw badRequest('SALE_REQUEST_INVALID_DATE_RANGE', 'fromDate must be on or before toDate');
    }

    const where: Prisma.sale_requestsWhereInput = {
      status: query.status,
      requested_by_contact_id: query.contactId,
      ...(query.customerId ? { customer_contacts: { customer_id: query.customerId } } : {}),
      ...(query.keyword ? { code: { contains: query.keyword, mode: 'insensitive' } } : {}),
      ...(query.fromDate || query.toDate
        ? {
            requested_date: {
              ...(query.fromDate ? { gte: calendarDate(query.fromDate) } : {}),
              ...(query.toDate ? { lte: calendarDate(query.toDate) } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.sale_requests.findMany({
        where,
        include: requestInclude,
        orderBy: [{ requested_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.sale_requests.count({ where }),
    ]);

    return paginate(rows.map(mapSaleRequest), total, query.page, query.limit);
  }

  async get(id: string) {
    return mapSaleRequestDetail(await this.find(this.prisma, id));
  }

  create(dto: CreateSaleRequestDto) {
    return this.write(async (tx) => {
      await this.references(tx, dto.requestedByContactId, dto.items);

      return mapSaleRequestDetail(
        await tx.sale_requests.create({
          data: {
            code: 'SR-' + randomBytes(12).toString('hex').toUpperCase(),
            requested_by_contact_id: dto.requestedByContactId,
            requested_date: calendarDate(dto.requestedDate),
            note: dto.note ?? null,
            sale_request_items: { create: this.items(dto.items) },
          },
          include: requestDetailInclude,
        }),
      );
    });
  }

  update(id: string, dto: UpdateSaleRequestDto) {
    return this.mutate(id, async (tx, current) => {
      this.requireStatus(current, ['DRAFT'], 'edit');
      await this.requireNoDocuments(tx, id, false);
      const contactId = dto.requestedByContactId ?? current.requested_by_contact_id;
      const items =
        dto.items ??
        current.sale_request_items.map((item) => ({
          productId: item.product_id,
          quantity: item.quantity.toString(),
          note: item.note,
        }));

      await this.references(tx, contactId, items);

      return tx.sale_requests.update({
        where: { id },
        data: {
          ...(dto.requestedByContactId !== undefined ? { requested_by_contact_id: contactId } : {}),
          ...(dto.requestedDate !== undefined
            ? { requested_date: calendarDate(dto.requestedDate) }
            : {}),
          ...(dto.note !== undefined ? { note: dto.note } : {}),
          ...(dto.items
            ? { sale_request_items: { deleteMany: {}, create: this.items(dto.items) } }
            : {}),
        },
        include: requestDetailInclude,
      });
    });
  }

  submit(id: string) {
    return this.transition(id, ['DRAFT'], 'SUBMITTED');
  }

  approve(id: string, dto: ApproveSaleRequestDto) {
    return this.transition(
      id,
      ['SUBMITTED', 'QUOTED'],
      'APPROVED',
      dto.note ? 'Approval note: ' + dto.note : undefined,
    );
  }

  reject(id: string, dto: SaleRequestReasonDto) {
    return this.transition(
      id,
      ['SUBMITTED', 'QUOTED'],
      'REJECTED',
      'Rejection reason: ' + dto.reason,
    );
  }

  cancel(id: string, dto: SaleRequestReasonDto) {
    return this.transition(
      id,
      ['DRAFT', 'SUBMITTED', 'QUOTED', 'APPROVED'],
      'CANCELLED',
      'Cancellation reason: ' + dto.reason,
    );
  }

  private transition(
    id: string,
    from: sale_request_status[],
    to: RequestTransition,
    note?: string,
  ) {
    return this.mutate(id, async (tx, current) => {
      this.requireStatus(
        current,
        from,
        { SUBMITTED: 'submit', APPROVED: 'approve', REJECTED: 'reject', CANCELLED: 'cancel' }[to],
      );

      if (to === 'CANCELLED' || to === 'REJECTED') {
        await this.requireNoDocuments(tx, id, true);
      } else {
        await this.references(
          tx,
          current.requested_by_contact_id,
          current.sale_request_items.map((item) => ({
            productId: item.product_id,
            quantity: item.quantity.toString(),
          })),
        );
      }

      return tx.sale_requests.update({
        where: { id },
        data: {
          status: to,
          ...(note ? { note: [current.note, note].filter(Boolean).join('\n') } : {}),
        },
        include: requestDetailInclude,
      });
    });
  }

  private requireStatus(
    current: SaleRequestDetail,
    allowed: sale_request_status[],
    action: string,
  ) {
    if (!allowed.includes(current.status)) {
      throw conflict(
        'SALE_REQUEST_INVALID_STATUS',
        `Cannot ${action} a sale request with status ${current.status}`,
      );
    }
  }

  private async requireNoDocuments(tx: Tx, id: string, activeOnly: boolean) {
    const quotes = await tx.quotations.count({
      where: {
        sale_request_id: id,
        ...(activeOnly ? { status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] } } : {}),
      },
    });
    const orders = await tx.sales_orders.count({
      where: { request_id: id, ...(activeOnly ? { status: { not: 'CANCELLED' } } : {}) },
    });

    if (quotes || orders) {
      throw conflict(
        'SALE_REQUEST_HAS_DOCUMENTS',
        'Resolve linked quotations and sales orders before changing this sale request',
      );
    }
  }

  private async references(tx: Tx, contactId: string, items: SaleRequestItemDto[]) {
    const contact = await tx.customer_contacts.findFirst({
      where: { id: contactId, deleted_at: null },
      select: { customers: { select: { status: true } } },
    });

    if (!contact) {
      throw notFound('CONTACT_NOT_FOUND', 'Customer contact not found or deleted');
    }

    if (contact.customers.status !== 'ACTIVE') {
      throw conflict(
        'CUSTOMER_INACTIVE',
        'The customer must be active before creating, editing, submitting or approving a sale request',
      );
    }

    if (!items.length) {
      throw badRequest('SALE_REQUEST_ITEMS_REQUIRED', 'At least one requested product is required');
    }

    const ids = items.map((item) => item.productId.toLowerCase());

    if (new Set(ids).size !== ids.length) {
      throw badRequest(
        'SALE_REQUEST_DUPLICATE_PRODUCT',
        'A product may appear only once per sale request',
      );
    }

    const products = await tx.products.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true },
    });

    if (products.length !== ids.length) {
      throw notFound('PRODUCT_NOT_FOUND', 'One or more requested products were not found');
    }

    if (products.some((product) => product.status !== 'ACTIVE')) {
      throw conflict('PRODUCT_INACTIVE', 'All requested products must be active');
    }
  }

  private items(items: SaleRequestItemDto[]) {
    return items.map((item) => ({
      product_id: item.productId.toLowerCase(),
      quantity: new Prisma.Decimal(item.quantity),
      note: item.note ?? null,
    }));
  }

  private async find(tx: Tx, id: string) {
    const request = await tx.sale_requests.findUnique({
      where: { id },
      include: requestDetailInclude,
    });

    if (!request) {
      throw notFound('SALE_REQUEST_NOT_FOUND', 'Sale request not found');
    }

    return request;
  }

  private mutate(
    id: string,
    operation: (tx: Tx, current: SaleRequestDetail) => Promise<SaleRequestDetail>,
  ) {
    return this.write(async (tx) => {
      // Future quotation/order creation must acquire this same parent lock.
      await tx.$queryRaw`SELECT id FROM sale_requests WHERE id = ${id}::uuid FOR UPDATE`;

      return mapSaleRequestDetail(await operation(tx, await this.find(tx, id)));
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
          'SALE_REQUEST_NOT_FOUND',
          'Sale request or a referenced record no longer exists',
        );
      }

      if (isPrismaError(error, 'P2003')) {
        throw conflict(
          'SALE_REQUEST_REFERENCE_CHANGED',
          'Sale request references changed; reload and retry',
        );
      }

      if (isPrismaError(error, 'P2002') || isPrismaTransactionConflict(error)) {
        throw conflict(
          'SALE_REQUEST_CONCURRENT_MODIFICATION',
          'Sale request changed concurrently; reload and retry',
        );
      }

      throw error;
    }
  }
}
