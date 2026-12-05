import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma, type QuotationStatus } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { businessDate, calendarDate } from '../../../common/request-validation.js';
import { assignedLocation, type AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Transaction } from '../../retail/retail.types.js';
import type {
  ChangeQuotationStatusDto,
  EditQuotationDto,
  QuotationDto,
  QuotationQueryDto,
} from './quotations.dto.js';

const detail = {
  branch: { select: { name: true } },
  items: { orderBy: { sequence: 'asc' } },
} satisfies Prisma.QuotationInclude;
const transitions: Record<QuotationStatus, readonly QuotationStatus[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: [],
  REJECTED: [],
  CANCELLED: [],
};

@Injectable()
export class QuotationsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
  ) {}

  list(
    principal: AuthPrincipal,
    query: QuotationQueryDto,
    filters?: Pick<Prisma.QuotationWhereInput, 'code' | 'createdAt' | 'validUntil'>,
  ) {
    const { page, limit, status, branchId } = query;
    const term = query.keyword?.trim();
    const where: Prisma.QuotationWhereInput = {
      AND: [this.scope(principal), { branchId, status, ...filters }],
      OR: term
        ? [
            { code: { contains: term, mode: 'insensitive' } },
            { customerName: { contains: term, mode: 'insensitive' } },
          ]
        : undefined,
    };

    return this.transactions.run(principal, { query }, { write: false }, async (_, tx) => {
      const total = await tx.quotation.count({ where });
      const rows = await tx.quotation.findMany({
        where,
        include: { branch: { select: { name: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      });

      return paginate(rows, total, page, limit);
    });
  }

  get(principal: AuthPrincipal, id: string) {
    return this.transactions.run(principal, { params: { id } }, { write: false }, (_, tx) =>
      this.find(tx, principal, id),
    );
  }

  expiring(
    principal: AuthPrincipal,
    from: Date,
    to: Date,
    branchId?: string,
    pagination = { skip: 0, take: 3 },
  ) {
    const where: Prisma.QuotationWhereInput = {
      AND: [
        this.scope(principal),
        { branchId, status: { in: ['DRAFT', 'SENT'] }, validUntil: { gte: from, lt: to } },
      ],
    };

    return this.transactions.run(principal, {}, { write: false }, async (_, tx) => {
      const total = await tx.quotation.count({ where });
      const rows = await tx.quotation.findMany({
        where,
        select: { code: true, validUntil: true, branch: { select: { name: true } } },
        orderBy: [{ validUntil: 'asc' }, { code: 'asc' }],
        ...pagination,
      });

      return { total, rows };
    });
  }

  create(principal: AuthPrincipal, body: QuotationDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'quotations.create', resource: 'Quotation' },
      },
      async (_, tx) => {
        const { data, items } = await this.prepare(tx, principal, body);

        const quotation = await tx.quotation.create({
          data: {
            ...data,
            businessId: principal.businessId,
            createdBy: principal.userId,
            code: 'BG-' + randomUUID().toUpperCase(),
          },
        });

        await tx.quotationItem.createMany({
          data: items.map((item) => ({ ...item, quotationId: quotation.id })),
        });

        return this.find(tx, principal, quotation.id);
      },
    );
  }

  edit(principal: AuthPrincipal, id: string, body: EditQuotationDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'quotations.edit', resource: 'Quotation' },
      },
      async (_, tx) => {
        const previous = await this.find(tx, principal, id);

        if (previous.status !== 'DRAFT') {
          throw conflict('QUOTATION_NOT_DRAFT', 'Chỉ có thể sửa báo giá nháp.');
        }

        const { data, items } = await this.prepare(tx, principal, body);
        const changed = await tx.quotation.updateMany({
          where: { ...this.scope(principal), id, status: 'DRAFT', version: body.version },
          data: { ...data, version: { increment: 1 } },
        });

        this.checkVersion(changed.count);
        await tx.quotationItem.deleteMany({
          where: { businessId: principal.businessId, quotationId: id },
        });
        await tx.quotationItem.createMany({
          data: items.map((item) => ({ ...item, quotationId: id })),
        });

        return this.find(tx, principal, id);
      },
    );
  }

  changeStatus(principal: AuthPrincipal, id: string, body: ChangeQuotationStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'SALES',
        audit: { action: 'quotations.changeStatus', resource: 'Quotation' },
      },
      async (_, tx) => {
        const previous = await this.find(tx, principal, id);

        if (!transitions[previous.status].includes(body.status)) {
          throw conflict(
            'QUOTATION_STATUS_INVALID',
            'Báo giá không thể chuyển sang trạng thái này.',
          );
        }

        if (['SENT', 'ACCEPTED'].includes(body.status) && previous.validUntil < businessDate()) {
          throw conflict('QUOTATION_EXPIRED', 'Báo giá đã hết hạn.');
        }

        const changed = await tx.quotation.updateMany({
          where: { ...this.scope(principal), id, status: previous.status, version: body.version },
          data: { status: body.status, version: { increment: 1 } },
        });

        this.checkVersion(changed.count);

        return this.find(tx, principal, id);
      },
    );
  }

  private scope(principal: AuthPrincipal): Prisma.QuotationWhereInput {
    return {
      businessId: principal.businessId,
      branchId: this.branchFilter(principal),
    };
  }

  private branchFilter(principal: AuthPrincipal) {
    const location = assignedLocation(principal);

    return location?.kind === 'warehouses'
      ? { in: [] }
      : (location?.id ?? principal.branchId ?? undefined);
  }

  private async find(tx: Transaction, principal: AuthPrincipal, id: string) {
    const quotation = await tx.quotation.findFirst({
      where: { ...this.scope(principal), id },
      include: detail,
    });

    if (!quotation) {
      throw notFound('QUOTATION_NOT_FOUND', 'Không tìm thấy báo giá trong phạm vi được cấp.');
    }

    return quotation;
  }

  private checkVersion(count: number) {
    if (!count) {
      throw conflict('QUOTATION_UPDATED', 'Báo giá đã thay đổi. Hãy tải lại trước khi tiếp tục.');
    }
  }

  private async prepare(tx: Transaction, principal: AuthPrincipal, body: QuotationDto) {
    const businessId = principal.businessId;
    const validUntil = calendarDate(body.validUntil);
    const productIds = [...new Set(body.items.map((line) => line.productId))];

    if (validUntil < businessDate()) {
      throw badRequest('QUOTATION_EXPIRY_INVALID', 'Ngày hiệu lực phải từ hôm nay trở đi.');
    }

    if (productIds.length !== body.items.length) {
      throw badRequest(
        'QUOTATION_DUPLICATE_PRODUCT',
        'Mỗi sản phẩm chỉ xuất hiện một lần trong báo giá.',
      );
    }

    const branch = await tx.branch.findFirst({
      where: {
        AND: [
          { id: body.branchId, businessId, status: 'ACTIVE' },
          { id: this.branchFilter(principal) },
        ],
      },
      select: { id: true },
    });
    const customer = await tx.customer.findFirst({
      where: {
        AND: [
          this.core.scope('Customer', principal),
          { id: body.customerId, businessId, status: 'ACTIVE' },
        ],
      },
      select: { id: true, name: true },
    });

    if (!branch || !customer) {
      throw notFound(
        'QUOTATION_REFERENCE_NOT_FOUND',
        'Không tìm thấy chi nhánh hoặc khách hàng đang hoạt động trong phạm vi được cấp.',
      );
    }

    const products = await tx.product.findMany({
      where: { businessId, id: { in: productIds }, status: 'ACTIVE' },
      select: { id: true, code: true, name: true, unit: true, sellingPrice: true },
    });
    const catalog = new Map(products.map((product) => [product.id, product]));
    const items = body.items.map((item, index) => {
      const product = catalog.get(item.productId);

      if (!product) {
        throw notFound(
          'QUOTATION_PRODUCT_NOT_FOUND',
          'Có sản phẩm chưa hoạt động hoặc nằm ngoài doanh nghiệp.',
        );
      }

      const quantity = new Prisma.Decimal(item.quantity);

      if (!quantity.gt(0)) {
        throw badRequest('QUOTATION_QUANTITY_INVALID', 'Số lượng phải lớn hơn 0.');
      }

      const unitPrice =
        item.unitPrice === undefined ? product.sellingPrice : new Prisma.Decimal(item.unitPrice);

      return {
        businessId,
        productId: product.id,
        itemCode: product.code,
        itemName: product.name,
        unit: product.unit,
        sequence: index + 1,
        quantity,
        unitPrice,
        lineTotal: quantity.mul(unitPrice).toDecimalPlaces(4),
      };
    });
    const totalAmount = items.reduce(
      (total, item) => total.plus(item.lineTotal),
      new Prisma.Decimal(0),
    );

    if (totalAmount.gte('10000000000000000')) {
      throw badRequest('QUOTATION_TOTAL_INVALID', 'Tổng tiền báo giá vượt giới hạn.');
    }

    return {
      items,
      data: {
        branchId: branch.id,
        customerId: customer.id,
        customerName: customer.name,
        validUntil,
        totalAmount,
        note: body.note || null,
      },
    };
  }
}
