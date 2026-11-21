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

        return this.core.list(
          'Promotion',
          principal,
          resourceQuery,
          { status: 'ACTIVE', startAt: { lte: new Date() }, endAt: { gt: new Date() } },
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

        return this.catalogRules.create('Promotion', body, principal, transaction);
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

        return this.core.safe(row);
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
        const data = validate(
          model,
          body,
          resource.fields.filter(
            (field) => !['roleId', 'branchId'].includes(field) || model !== 'User',
          ),
        );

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

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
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
}
