import { Injectable } from '@nestjs/common';
import { Prisma, type policy_status } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreatePriceListDto, ListPriceListsQueryDto, PriceListItemDto, ReplacePriceListItemsDto, UpdatePriceListDto } from './price-list.dto.js';
import { priceListDetailInclude, toPriceListDetailResponse, toPriceListResponse } from './price-list.mapper.js';

type Transaction = Prisma.TransactionClient;
const date = (value: string) => new Date(value + 'T00:00:00.000Z');

@Injectable()
export class PriceListsService {
  constructor(private readonly prisma: PrismaService) { }

  async list(query: ListPriceListsQueryDto) {
    const activeOn = query.activeOn ? date(query.activeOn) : undefined;
    const where: Prisma.price_listsWhereInput = {
      ...(query.keyword ? { name: { contains: query.keyword, mode: 'insensitive' } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customer_id: query.customerId } : {}),
      ...(query.customerGroupId ? { customer_group_id: query.customerGroupId } : {}),
      ...(activeOn ? { start_date: { lte: activeOn }, OR: [{ end_date: null }, { end_date: { gte: activeOn } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.price_lists.findMany({
        where, orderBy: [{ start_date: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit, take: query.limit
      }),
      this.prisma.price_lists.count({ where }),
    ]);
    return paginate(rows.map(toPriceListResponse), total, query.page, query.limit);
  }

  async get(id: string) {
    return toPriceListDetailResponse(
      await this.find(this.prisma, id));
  }

  create(dto: CreatePriceListDto) {
    this.validateAudience(dto.customerId, dto.customerGroupId);
    this.validateDates(dto.startDate, dto.endDate);
    this.validateUniqueItems(dto.items);
    return this.write(async tx => {
      await this.requireReferences(tx, dto.customerId, dto.customerGroupId, dto.items);
      const row = await tx.price_lists.create({
        data: {
          name: dto.name, start_date: date(dto.startDate), end_date: dto.endDate ? date(dto.endDate) : null,
          customer_id: dto.customerId ?? null, customer_group_id: dto.customerGroupId ?? null,
          price_list_items: { create: this.itemData(dto.items) },
        }, include: priceListDetailInclude
      });
      return toPriceListDetailResponse(row);
    });
  }

  update(id: string, dto: UpdatePriceListDto) {
    return this.write(async tx => {
      const current = await this.find(tx, id);
      const customerId = dto.customerId === undefined ? current.customer_id : dto.customerId;
      const groupId = dto.customerGroupId === undefined ? current.customer_group_id : dto.customerGroupId;
      const startDate = dto.startDate ?? current.start_date.toISOString().slice(0, 10);
      const endDate = dto.endDate === undefined ? current.end_date?.toISOString().slice(0, 10) : dto.endDate;
      this.validateAudience(customerId, groupId);
      this.validateDates(startDate, endDate);
      await this.requireReferences(tx, customerId, groupId, []);
      const row = await tx.price_lists.update({
        where: { id }, data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.startDate !== undefined ? { start_date: date(dto.startDate) } : {}),
          ...(dto.endDate !== undefined ? { end_date: dto.endDate ? date(dto.endDate) : null } : {}),
          ...(dto.customerId !== undefined ? { customer_id: dto.customerId } : {}),
          ...(dto.customerGroupId !== undefined ? { customer_group_id: dto.customerGroupId } : {}),
        }, include: priceListDetailInclude
      });
      return toPriceListDetailResponse(row);
    });
  }

  replaceItems(id: string, dto: ReplacePriceListItemsDto) {
    this.validateUniqueItems(dto.items);
    return this.write(async tx => {
      await this.find(tx, id);
      await this.requireReferences(tx, undefined, undefined, dto.items);
      const row = await tx.price_lists.update({
        where: { id }, data: {
          price_list_items: { deleteMany: {}, create: this.itemData(dto.items) },
        }, include: priceListDetailInclude
      });
      return toPriceListDetailResponse(row);
    });
  }
  //@Todo: merge into an api
  activate(id: string) {
    return this.transition(id, 'ACTIVE');
  }
  deactivate(id: string) {
    return this.transition(id, 'INACTIVE');
  }

  private transition(id: string, status: policy_status) {
    return this.write(async tx => {
      const current = await this.find(tx, id);
      if (status === 'ACTIVE' && current.price_list_items.length === 0) {
        throw conflict('PRICE_LIST_EMPTY', 'A price list must contain at least one item before activation');
      }
      if (current.status === status) throw conflict('PRICE_LIST_INVALID_STATUS', `Price list is already ${status}`);
      if (status === 'INACTIVE' && current.status !== 'ACTIVE') {
        throw conflict('PRICE_LIST_INVALID_STATUS', 'Only an active price list can be deactivated');
      }
      const row = await tx.price_lists.update({ where: { id }, data: { status }, include: priceListDetailInclude });
      return toPriceListDetailResponse(row);
    });
  }

  private validateAudience(customerId?: string | null, groupId?: string | null) {
    if (customerId && groupId) throw badRequest('PRICE_LIST_MULTIPLE_AUDIENCES', 'Specify either customerId or customerGroupId, not both');
  }

  private validateDates(start: string, end?: string | null) {
    if (end && end < start) throw badRequest('PRICE_LIST_INVALID_DATE_RANGE', 'endDate must be on or after startDate');
  }

  private validateUniqueItems(items: PriceListItemDto[]) {
    const keys = new Set<string>();
    for (const item of items) {
      const quantity = new Prisma.Decimal(item.minQuantity ?? '1').toFixed(3);
      const key = item.productId.toLowerCase() + ':' + quantity;
      if (keys.has(key)) throw badRequest('PRICE_LIST_DUPLICATE_ITEM', 'Product and minimum quantity tiers must be unique');
      keys.add(key);
    }
  }

  private itemData(items: PriceListItemDto[]) {
    return items.map(item => ({
      product_id: item.productId, price: new Prisma.Decimal(item.price),
      min_quantity: new Prisma.Decimal(item.minQuantity ?? '1')
    }));
  }

  private async requireReferences(tx: Transaction, customerId: string | null | undefined,
    groupId: string | null | undefined, items: PriceListItemDto[]) {
    if (customerId && !(await tx.customers.findUnique({ where: { id: customerId }, select: { id: true } }))) {
      throw notFound('CUSTOMER_NOT_FOUND', 'Customer not found');
    }
    if (groupId && !(await tx.customer_groups.findUnique({ where: { id: groupId }, select: { id: true } }))) {
      throw notFound('CUSTOMER_GROUP_NOT_FOUND', 'Customer group not found');
    }
    const ids = [...new Set(items.map(item => item.productId.toLowerCase()))];
    if (ids.length) {
      const products = await tx.products.findMany({ where: { id: { in: ids } }, select: { id: true } });
      if (products.length !== ids.length) throw notFound('PRODUCT_NOT_FOUND', 'One or more products were not found');
    }
  }

  private async find(tx: Transaction, id: string) {
    const row = await tx.price_lists.findUnique({ where: { id }, include: priceListDetailInclude });
    if (!row) throw notFound('PRICE_LIST_NOT_FOUND', 'Price list not found');
    return row;
  }

  private async write<T>(operation: (tx: Transaction) => Promise<T>): Promise<T> {
    try { return await this.prisma.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw conflict('PRICE_LIST_DUPLICATE_ITEM', 'Product and minimum quantity tiers must be unique');
        if (error.code === 'P2025') throw notFound('PRICE_LIST_NOT_FOUND', 'Price list not found');
        if (error.code === 'P2003') throw conflict('PRICE_LIST_REFERENCE_CHANGED', 'A referenced customer, group, or product changed; reload and retry');
        if (error.code === 'P2034') throw conflict('PRICE_LIST_CONCURRENT_MODIFICATION', 'Price list changed concurrently; reload and retry');
      }
      throw error;
    }
  }
}
