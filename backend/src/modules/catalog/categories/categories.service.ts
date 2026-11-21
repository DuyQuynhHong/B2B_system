import { Injectable } from '@nestjs/common';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { invalid, validate } from '../../retail/retail.validation.js';
import * as Dto from './categories.dto.js';
import * as Queries from './categories.query.dto.js';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  exportCategories(principal: Principal, query: Queries.ProductCategoryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES.ProductCategory!;
        const model = resource.model;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listCategories(principal: Principal, query: Queries.ProductCategoryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES.ProductCategory!;
        const model = resource.model;

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createCategory(principal: Principal, body: Dto.CreateCategoryDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'CATALOG',
        audit: {
          action: 'categories.createCategory',
          resource: 'ProductCategory',
          model: 'ProductCategory',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('ProductCategory', body, principal, transaction);
      },
    );
  }

  updateCategoryStatus(principal: Principal, id: string, body: Dto.UpdateCategoryStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: {
          action: 'categories.updateCategoryStatus',
          resource: 'ProductCategory',
          model: 'ProductCategory',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES.ProductCategory!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  getCategory(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES.ProductCategory!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateCategory(principal: Principal, id: string, body: Dto.UpdateCategoryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: {
          action: 'categories.updateCategory',
          resource: 'ProductCategory',
          model: 'ProductCategory',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES.ProductCategory!;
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
}
