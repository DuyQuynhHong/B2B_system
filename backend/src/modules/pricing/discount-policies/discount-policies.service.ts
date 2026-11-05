import { isPrismaError } from '../../../common/prisma-errors.js';
import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type discount_type,
  type policy_status,
} from '../../../../generated/prisma/client.js';
import { paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { discountPolicyError } from './discount-policy.errors.js';
import {
  CreateDiscountPolicyDto,
  ListDiscountPoliciesQueryDto,
  UpdateDiscountPolicyDto,
} from './discount-policy.dto.js';
import { toDiscountPolicyResponse } from './discount-policy.mapper.js';

type Transaction = Prisma.TransactionClient;
const date = (value: string) => new Date(value + 'T00:00:00.000Z');

@Injectable()
export class DiscountPoliciesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListDiscountPoliciesQueryDto) {
    const activeOn = query.activeOn ? date(query.activeOn) : undefined;
    const where: Prisma.discount_policiesWhereInput = {
      ...(query.keyword ? { name: { contains: query.keyword, mode: 'insensitive' } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerGroupId ? { customer_group_id: query.customerGroupId } : {}),
      ...(query.productId ? { product_id: query.productId } : {}),
      ...(activeOn
        ? {
            start_date: { lte: activeOn },
            OR: [{ end_date: null }, { end_date: { gte: activeOn } }],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.discount_policies.findMany({
        where,
        orderBy: [{ start_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.discount_policies.count({ where }),
    ]);

    return paginate(rows.map(toDiscountPolicyResponse), total, query.page, query.limit);
  }

  async get(id: string) {
    return toDiscountPolicyResponse(await this.find(this.prisma, id));
  }

  create(dto: CreateDiscountPolicyDto) {
    this.validate(
      dto.discountType,
      dto.discountValue,
      dto.minQuantity,
      dto.maxQuantity,
      dto.startDate,
      dto.endDate,
    );

    return this.write(async (tx) => {
      await this.requireReferences(tx, dto.customerGroupId, dto.productId);
      const row = await tx.discount_policies.create({
        data: {
          name: dto.name,
          discount_type: dto.discountType,
          discount_value: new Prisma.Decimal(dto.discountValue),
          min_quantity: dto.minQuantity ? new Prisma.Decimal(dto.minQuantity) : null,
          max_quantity: dto.maxQuantity ? new Prisma.Decimal(dto.maxQuantity) : null,
          start_date: date(dto.startDate),
          end_date: dto.endDate ? date(dto.endDate) : null,
          customer_group_id: dto.customerGroupId ?? null,
          product_id: dto.productId ?? null,
        },
      });

      return toDiscountPolicyResponse(row);
    });
  }

  update(id: string, dto: UpdateDiscountPolicyDto) {
    return this.write(async (tx) => {
      const current = await this.find(tx, id);
      const discountType = dto.discountType ?? current.discount_type;
      const discountValue = dto.discountValue ?? current.discount_value.toString();
      const minQuantity =
        dto.minQuantity === undefined ? current.min_quantity?.toString() : dto.minQuantity;
      const maxQuantity =
        dto.maxQuantity === undefined ? current.max_quantity?.toString() : dto.maxQuantity;
      const startDate = dto.startDate ?? current.start_date.toISOString().slice(0, 10);
      const endDate =
        dto.endDate === undefined ? current.end_date?.toISOString().slice(0, 10) : dto.endDate;
      const groupId =
        dto.customerGroupId === undefined ? current.customer_group_id : dto.customerGroupId;
      const productId = dto.productId === undefined ? current.product_id : dto.productId;

      this.validate(discountType, discountValue, minQuantity, maxQuantity, startDate, endDate);
      await this.requireReferences(tx, groupId, productId);
      const row = await tx.discount_policies.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.discountType !== undefined ? { discount_type: dto.discountType } : {}),
          ...(dto.discountValue !== undefined
            ? { discount_value: new Prisma.Decimal(dto.discountValue) }
            : {}),
          ...(dto.minQuantity !== undefined
            ? { min_quantity: dto.minQuantity ? new Prisma.Decimal(dto.minQuantity) : null }
            : {}),
          ...(dto.maxQuantity !== undefined
            ? { max_quantity: dto.maxQuantity ? new Prisma.Decimal(dto.maxQuantity) : null }
            : {}),
          ...(dto.startDate !== undefined ? { start_date: date(dto.startDate) } : {}),
          ...(dto.endDate !== undefined
            ? { end_date: dto.endDate ? date(dto.endDate) : null }
            : {}),
          ...(dto.customerGroupId !== undefined ? { customer_group_id: dto.customerGroupId } : {}),
          ...(dto.productId !== undefined ? { product_id: dto.productId } : {}),
        },
      });

      return toDiscountPolicyResponse(row);
    });
  }

  setStatus(id: string, status: policy_status) {
    return this.write(async (tx) => {
      const current = await this.find(tx, id);

      if (current.status === status) {
        throw discountPolicyError('DISCOUNT_POLICY_INVALID_STATUS');
      }

      if (status === 'INACTIVE' && current.status !== 'ACTIVE') {
        throw discountPolicyError('DISCOUNT_POLICY_INVALID_STATUS');
      }

      const row = await tx.discount_policies.update({ where: { id }, data: { status } });

      return toDiscountPolicyResponse(row);
    });
  }

  private validate(
    type: discount_type,
    value: string,
    min: string | null | undefined,
    max: string | null | undefined,
    start: string,
    end: string | null | undefined,
  ) {
    const discount = new Prisma.Decimal(value);

    if (type === 'PERCENTAGE' && discount.gt(100)) {
      throw discountPolicyError('DISCOUNT_POLICY_INVALID_PERCENTAGE');
    }

    if (min && max && new Prisma.Decimal(max).lt(new Prisma.Decimal(min))) {
      throw discountPolicyError('DISCOUNT_POLICY_INVALID_QUANTITY_RANGE');
    }

    if (end && end < start) {
      throw discountPolicyError('DISCOUNT_POLICY_INVALID_DATE_RANGE');
    }
  }

  private async requireReferences(
    tx: Transaction,
    groupId?: string | null,
    productId?: string | null,
  ) {
    if (
      groupId &&
      !(await tx.customer_groups.findUnique({ where: { id: groupId }, select: { id: true } }))
    ) {
      throw discountPolicyError('CUSTOMER_GROUP_NOT_FOUND');
    }

    if (
      productId &&
      !(await tx.products.findUnique({ where: { id: productId }, select: { id: true } }))
    ) {
      throw discountPolicyError('PRODUCT_NOT_FOUND');
    }
  }

  private async find(tx: Transaction, id: string) {
    const row = await tx.discount_policies.findUnique({ where: { id } });

    if (!row) {
      throw discountPolicyError('DISCOUNT_POLICY_NOT_FOUND');
    }

    return row;
  }

  private async write<T>(operation: (tx: Transaction) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (isPrismaError(error)) {
        if (error.code === 'P2025') {
          throw discountPolicyError('DISCOUNT_POLICY_NOT_FOUND');
        }

        if (error.code === 'P2003') {
          throw discountPolicyError('DISCOUNT_POLICY_REFERENCE_CHANGED');
        }

        if (error.code === 'P2034') {
          throw discountPolicyError('DISCOUNT_POLICY_CONCURRENT_MODIFICATION');
        }
      }

      throw error;
    }
  }
}
