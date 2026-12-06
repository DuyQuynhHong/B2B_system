import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { forbidden } from '../../../common/http-errors.js';
import { paginate, PaginatedResult } from '../../../common/paginated-result.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row, Transaction } from '../../retail/retail.types.js';
import { allow, decimal, invalid, validate } from '../../retail/retail.validation.js';
import * as Dto from './promotions.dto.js';
import * as Queries from './promotions.query.dto.js';

@Injectable()
export class PromotionsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  listAvailablePromotions(principal: Principal, query: Queries.PromotionQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query.branchId),
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const { resourceQuery } = this.promotionStateFilter(query);

        return this.core.list(
          'Promotion',
          principal,
          resourceQuery,
          {
            status: 'ACTIVE',
            startAt: { lte: new Date() },
            endAt: { gt: new Date() },
          },
          transaction,
        );
      },
    );
  }

  calculatePromotion(principal: Principal, body: Dto.CalculatePromotionDto) {
    return this.transactions.run(
      this.branchPrincipal(principal),
      { body },
      {
        write: true,
        audit: {
          action: 'promotions.calculatePromotion',
          resource: 'Promotion',
          model: 'Promotion',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        allow(body, ['promotionId', 'subtotal']);
        const promotion = await this.core.reference(
          'Promotion',
          body.promotionId,
          principal,
          transaction,
        );
        const subtotal = decimal(body.subtotal);

        return {
          promotionId: promotion.id,
          discountAmount: this.catalogRules.promotionDiscount(promotion, subtotal),
        };
      },
    );
  }

  exportPromotions(principal: Principal, query: Queries.PromotionQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query.branchId),
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Promotion']!;
        const model = resource.model;
        const { resourceQuery, extraFilter } = this.promotionStateFilter(query);

        return this.core.csv(
          model,
          (await this.core.list(
            model,
            principal,
            resourceQuery,
            extraFilter,
            transaction,
            true,
          )) as Row[],
          principal,
        );
      },
    );
  }

  listPromotions(principal: Principal, query: Queries.PromotionQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query.branchId),
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Promotion']!;
        const model = resource.model;
        const { resourceQuery, extraFilter } = this.promotionStateFilter(query);

        const result = (await this.core.list(
          model,
          principal,
          resourceQuery,
          extraFilter,
          transaction,
        )) as PaginatedResult<Row>;
        const promotionIds = result.data.map((promotion) => String(promotion.id));
        const branches = promotionIds.length
          ? await transaction.promotionBranch.findMany({
              where: { businessId: principal.businessId, promotionId: { in: promotionIds } },
              select: { promotionId: true, branchId: true },
            })
          : [];
        const branchIdsByPromotion = new Map<string, string[]>();

        for (const branch of branches) {
          const ids = branchIdsByPromotion.get(branch.promotionId) ?? [];

          ids.push(branch.branchId);
          branchIdsByPromotion.set(branch.promotionId, ids);
        }

        const usage = promotionIds.length
          ? await transaction.order.groupBy({
              by: ['promotionId', 'secondPromotionId'],
              where: {
                ...this.usageScope(principal),
                OR: [
                  { promotionId: { in: promotionIds } },
                  { secondPromotionId: { in: promotionIds } },
                ],
              },
              _count: { _all: true },
            })
          : [];
        const usageByPromotion = new Map<string, number>();

        for (const entry of usage) {
          for (const id of [entry.promotionId, entry.secondPromotionId]) {
            if (id) {
              usageByPromotion.set(id, (usageByPromotion.get(id) ?? 0) + entry._count._all);
            }
          }
        }

        return new PaginatedResult(
          result.data.map((promotion) => ({
            ...this.core.safe(promotion),
            branchIds:
              branchIdsByPromotion.get(String(promotion.id)) ??
              (typeof promotion.branchId === 'string' ? [promotion.branchId] : []),
            usageCount: usageByPromotion.get(String(promotion.id)) ?? 0,
          })),
          result.meta,
        );
      },
    );
  }

  createPromotion(principal: Principal, body: Dto.CreatePromotionDto, branchId?: string) {
    return this.transactions.run(
      this.branchPrincipal(principal, branchId),
      { body },
      {
        write: true,
        audit: { action: 'promotions.createPromotion', resource: 'Promotion', model: 'Promotion' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        const { branchIds: rawBranchIds, ...promotionBody } = body;
        const branchIds = rawBranchIds as string[] | undefined;
        const resolvedBranchIds =
          branchIds ??
          (typeof body.branchId === 'string'
            ? [body.branchId]
            : principal.branchId
              ? [principal.branchId]
              : []);

        this.assertBranchSelection(principal, resolvedBranchIds);

        if (branchIds !== undefined || principal.branchId) {
          promotionBody.branchId = null;
        }

        const promotion = await this.catalogRules.create(
          'Promotion',
          promotionBody,
          principal,
          transaction,
        );

        await this.replacePromotionBranches(
          String(promotion.id),
          resolvedBranchIds,
          principal,
          transaction,
        );

        return { ...promotion, branchIds: resolvedBranchIds };
      },
    );
  }

  deactivatePromotion(
    principal: Principal,
    id: string,
    body: Dto.DeactivatePromotionDto,
    branchId?: string,
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, branchId),
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'promotions.deactivatePromotion',
          resource: 'Promotion',
          model: 'Promotion',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        const row = await this.core.get('Promotion', id, principal, transaction);

        await this.assertEditable(row, principal, transaction);
        allow(body, []);

        return transaction.promotion.update({
          where: { id },
          data: { status: 'INACTIVE' },
        });
      },
    );
  }

  activatePromotion(
    principal: Principal,
    id: string,
    body: Dto.ActivatePromotionDto,
    branchId?: string,
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, branchId),
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'promotions.activatePromotion',
          resource: 'Promotion',
          model: 'Promotion',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        const row = await this.core.get('Promotion', id, principal, transaction);

        await this.assertEditable(row, principal, transaction);
        allow(body, []);

        return transaction.promotion.update({
          where: { id },
          data: { status: 'ACTIVE' },
        });
      },
    );
  }

  getPromotion(principal: Principal, id: string, branchId?: string) {
    return this.transactions.run(
      this.branchPrincipal(principal, branchId),
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Promotion']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        const businessId = principal.businessId;
        const categoryIds =
          Array.isArray(row.categoryIds) && row.categoryIds.length
            ? (row.categoryIds as string[])
            : typeof row.categoryId === 'string'
              ? [row.categoryId]
              : [];
        const productIds = (row.productIds as string[] | undefined) ?? [];
        const [branches, categories, products, usageCount] = await Promise.all([
          transaction.branch.findMany({
            where: {
              businessId,
              OR: [
                { promotionBranches: { some: { promotionId: id } } },
                ...(typeof row.branchId === 'string' ? [{ id: row.branchId }] : []),
              ],
            },
            orderBy: { name: 'asc' },
            select: { id: true, name: true },
          }),
          transaction.productCategory.findMany({
            where: { businessId, id: { in: categoryIds } },
            orderBy: { name: 'asc' },
            select: { name: true },
          }),
          transaction.product.findMany({
            where: { businessId, id: { in: productIds } },
            orderBy: { name: 'asc' },
            select: { name: true },
          }),
          transaction.order.count({
            where: {
              ...this.usageScope(principal),
              OR: [{ promotionId: id }, { secondPromotionId: id }],
            },
          }),
        ]);

        return {
          ...this.core.safe(row),
          categoryIds,
          branchIds: branches.map((branch) => branch.id),
          branchNames: branches.map((branch) => branch.name),
          targetNames: [...categories, ...products].map(({ name }) => name),
          usageCount,
        };
      },
    );
  }

  listUsage(actor: Principal, id: string, query: Queries.PromotionUsageQueryDto) {
    const principal = this.branchPrincipal(actor, query.branchId);

    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (_, transaction) => {
        await this.core.get('Promotion', id, principal, transaction);
        const where = {
          ...this.usageScope(principal),
          OR: [{ promotionId: id }, { secondPromotionId: id }],
        };
        const [orders, count] = await Promise.all([
          transaction.order.findMany({
            where,
            orderBy: [{ orderDate: 'desc' }, { id: 'desc' }],
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            select: {
              id: true,
              code: true,
              orderDate: true,
              totalAmount: true,
              currency: true,
              customers: { select: { name: true } },
              branches: { select: { name: true } },
            },
          }),
          transaction.order.count({ where }),
        ]);

        return paginate(
          orders.map((order) => ({
            orderId: order.id,
            orderCode: order.code,
            usedAt: order.orderDate,
            customerName: order.customers?.name ?? null,
            branchName: order.branches.name,
            totalAmount: order.totalAmount.toString(),
            currency: order.currency,
          })),
          count,
          query.page,
          query.limit,
        );
      },
    );
  }

  private usageScope(principal: Principal): Prisma.OrderWhereInput {
    return {
      businessId: principal.businessId,
      ...(principal.branchId ? { branchId: principal.branchId } : {}),
      status: { notIn: ['DRAFT', 'CANCELLED'] },
    };
  }

  updatePromotion(
    principal: Principal,
    id: string,
    body: Dto.UpdatePromotionDto,
    branchId?: string,
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, branchId),
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'promotions.updatePromotion', resource: 'Promotion', model: 'Promotion' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Promotion']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);

        await this.assertEditable(row, principal, transaction);
        const { branchIds: rawBranchIds, ...promotionBody } = body;
        const branchIds =
          rawBranchIds === undefined
            ? body.branchId === undefined
              ? undefined
              : typeof body.branchId === 'string'
                ? [body.branchId]
                : []
            : (rawBranchIds as string[]);
        const data = validate(
          model,
          promotionBody,
          resource.fields.filter(
            (field) => !['roleId', 'branchId'].includes(field) || model !== 'User',
          ),
        );

        if (branchIds !== undefined) {
          this.assertBranchSelection(principal, branchIds);
          data.branchId = rawBranchIds === undefined ? body.branchId : null;
        }

        if (data.categoryIds !== undefined && data.categoryId === undefined) {
          data.categoryId = null;
        } else if (data.categoryId !== undefined && data.categoryIds === undefined) {
          data.categoryIds = typeof data.categoryId === 'string' ? [data.categoryId] : [];
        }

        if (!Object.keys(data).length) {
          invalid('Provide at least one editable field');
        }

        await this.core.references(model, data, principal, transaction);
        await this.catalogRules.validateCombined(
          model,
          { ...row, ...data },
          principal,
          transaction,
        );

        const updated = this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
        const savedBranchIds =
          branchIds === undefined
            ? undefined
            : await this.replacePromotionBranches(id, branchIds, principal, transaction);

        return {
          ...updated,
          ...(savedBranchIds === undefined ? {} : { branchIds: savedBranchIds }),
        };
      },
    );
  }

  private promotionStateFilter(query: Input): { resourceQuery: Input; extraFilter: Input } {
    const { state, branchId: _branchId, ...resourceQuery } = query;
    const now = new Date();
    let extraFilter: Input = {};

    if (state === 'RUNNING') {
      extraFilter = { status: 'ACTIVE', startAt: { lte: now }, endAt: { gt: now } };
    } else if (state === 'UPCOMING') {
      extraFilter = { status: 'ACTIVE', startAt: { gt: now } };
    } else if (state === 'EXPIRED') {
      extraFilter = { status: 'ACTIVE', endAt: { lte: now } };
    } else if (state === 'INACTIVE') {
      extraFilter = { status: 'INACTIVE' };
    }

    return { resourceQuery, extraFilter };
  }

  private branchPrincipal(principal: Principal, requestedBranchId?: string): Principal {
    const location = assignedLocation(principal);
    const branchId = location?.kind === 'branches' ? location.id : principal.branchId;

    if (location?.kind === 'warehouses' || (!branchId && principal.warehouseId)) {
      throw forbidden(
        'PROMOTION_BRANCH_REQUIRED',
        'Khuyến mãi chỉ áp dụng tại chi nhánh bán hàng.',
      );
    }

    if (branchId && requestedBranchId && branchId !== requestedBranchId) {
      throw forbidden(
        'PROMOTION_BRANCH_FORBIDDEN',
        'Bạn chỉ có thể truy cập khuyến mãi của chi nhánh được phân công.',
      );
    }

    return { ...principal, branchId: branchId ?? requestedBranchId ?? null };
  }

  private assertBranchSelection(principal: Principal, branchIds: string[]) {
    if (principal.branchId && (branchIds.length !== 1 || branchIds[0] !== principal.branchId)) {
      throw forbidden(
        'PROMOTION_BRANCH_FORBIDDEN',
        'Khuyến mãi tạo hoặc sửa tại chi nhánh phải áp dụng riêng cho chi nhánh đó.',
      );
    }
  }

  private async assertEditable(row: Row, principal: Principal, transaction: Transaction) {
    if (!principal.branchId) {
      return;
    }

    const branches =
      typeof row.branchId === 'string'
        ? [row.branchId]
        : (
            await transaction.promotionBranch.findMany({
              where: { businessId: principal.businessId, promotionId: String(row.id) },
              select: { branchId: true },
            })
          ).map(({ branchId }) => branchId);

    this.assertBranchSelection(principal, branches);
  }

  private async replacePromotionBranches(
    promotionId: string,
    branchIds: string[],
    principal: Principal,
    transaction: Transaction,
  ) {
    for (const branchId of branchIds) {
      await this.core.reference('Branch', branchId, principal, transaction);

      if (principal.branchId && branchId !== principal.branchId) {
        invalid('Cannot apply a promotion outside your branch');
      }
    }

    await transaction.promotionBranch.deleteMany({
      where: { businessId: principal.businessId, promotionId },
    });

    if (branchIds.length) {
      await transaction.promotionBranch.createMany({
        data: branchIds.map((branchId) => ({
          businessId: principal.businessId,
          promotionId,
          branchId,
        })),
      });
    }

    return branchIds;
  }
}
