import { Injectable } from '@nestjs/common';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row } from '../../retail/retail.types.js';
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
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const { resourceQuery } = this.promotionStateFilter(query);
        const branchFilter: Input = principal.branchId
          ? {
              OR: [
                { branchId: principal.branchId },
                {
                  branchId: null,
                  promotionBranches: {
                    some: { branchId: principal.branchId },
                  },
                },
                {
                  branchId: null,
                  promotionBranches: { none: { businessId: principal.businessId } },
                },
              ],
            }
          : {};

        return this.core.list(
          'Promotion',
          principal,
          resourceQuery,
          {
            status: 'ACTIVE',
            startAt: { lte: new Date() },
            endAt: { gt: new Date() },
            ...branchFilter,
          },
          transaction,
        );
      },
    );
  }

  calculatePromotion(principal: Principal, body: Dto.CalculatePromotionDto) {
    return this.transactions.run(
      principal,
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
      principal,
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
      principal,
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
              by: ['promotionId'],
              where: {
                businessId: principal.businessId,
                promotionId: { in: promotionIds },
                status: { not: 'CANCELLED' },
              },
              _count: { _all: true },
            })
          : [];
        const usageByPromotion = new Map(
          usage.map((entry) => [entry.promotionId, entry._count._all]),
        );

        return new PaginatedResult(
          result.data.map((promotion) => ({
            ...this.core.safe(promotion),
            branchIds: branchIdsByPromotion.get(String(promotion.id)) ?? [],
            usageCount: usageByPromotion.get(String(promotion.id)) ?? 0,
          })),
          result.meta,
        );
      },
    );
  }

  createPromotion(principal: Principal, body: Dto.CreatePromotionDto) {
    return this.transactions.run(
      principal,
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
          branchIds ?? (typeof body.branchId === 'string' ? [body.branchId] : []);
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

  deactivatePromotion(principal: Principal, id: string, body: Dto.DeactivatePromotionDto) {
    return this.transactions.run(
      principal,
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

        await this.core.get('Promotion', id!, principal, transaction);
        allow(body, []);

        return transaction.promotion.update({
          where: { id },
          data: { status: 'INACTIVE' },
        });
      },
    );
  }

  activatePromotion(principal: Principal, id: string, body: Dto.ActivatePromotionDto) {
    return this.transactions.run(
      principal,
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

        await this.core.get('Promotion', id!, principal, transaction);
        allow(body, []);

        return transaction.promotion.update({
          where: { id },
          data: { status: 'ACTIVE' },
        });
      },
    );
  }

  getPromotion(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Promotion']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        const branches = await transaction.promotionBranch.findMany({
          where: { businessId: principal.businessId, promotionId: id },
          select: { branchId: true },
        });

        return { ...this.core.safe(row), branchIds: branches.map((branch) => branch.branchId) };
      },
    );
  }

  updatePromotion(principal: Principal, id: string, body: Dto.UpdatePromotionDto) {
    return this.transactions.run(
      principal,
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
          data.branchId = rawBranchIds === undefined ? body.branchId : null;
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
    const { state, ...resourceQuery } = query;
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

  private async replacePromotionBranches(
    promotionId: string,
    branchIds: string[],
    principal: Principal,
    transaction: import('../../retail/retail.types.js').Transaction,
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
