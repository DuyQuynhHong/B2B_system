import { Injectable } from '@nestjs/common';
import { CsvService } from '../../../common/csv/csv.service.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { MODEL_METADATA } from '../../retail/model-metadata.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, UploadedAsset } from '../../retail/retail.types.js';
import { allow, invalid, object, sum, validate } from '../../retail/retail.validation.js';
import * as Dto from './customers.dto.js';
import * as Queries from './customers.query.dto.js';

@Injectable()
export class CustomersService {
  constructor(
    private readonly csv: CsvService,
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  importCustomers(principal: Principal, body: Dto.ImportCustomersDto, file?: UploadedAsset) {
    return this.transactions.run(
      principal,
      { body, file },
      {
        write: true,
        audit: { action: 'customers.importCustomers', resource: 'Customer', model: 'Customer' },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;

        allow(body, ['rows']);
        const rows = context.file ? this.csv.parse(context.file.buffer) : body.rows;

        if (!Array.isArray(rows) || rows.length < 1 || rows.length > 1000) {
          invalid('Import accepts 1 to 1000 rows (JSON rows or UTF-8 CSV file)');
        }

        await this.core.quota(model, principal, transaction, rows.length);
        const created: Row[] = [];

        for (const raw of rows as unknown[]) {
          const input = object(raw);

          for (const [key, value] of Object.entries(input)) {
            const field = MODEL_METADATA[model]!.fields[key];

            if (value === '' && field?.nullable) {
              input[key] = null;
            } else if (typeof value === 'string' && field?.type === 'Int') {
              input[key] = Number(value);
            }
          }

          created.push(await this.catalogRules.create('Customer', input, principal, transaction));
        }

        return { imported: created.length, data: created };
      },
    );
  }

  exportCustomers(principal: Principal, query: Queries.CustomerQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listCustomers(principal: Principal, query: Queries.CustomerQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createCustomer(principal: Principal, body: Dto.CreateCustomerDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: { action: 'customers.createCustomer', resource: 'Customer', model: 'Customer' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('Customer', body, principal, transaction);
      },
    );
  }

  listCustomerReturns(principal: Principal, id: string, query: Queries.SaleReturnQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;
        const id = params.id!;
        const parentId = id ?? params.branchId!;
        const parent = model;

        await this.core.get(parent, parentId, principal, transaction);
        const [linkedModel, filter] = ['SaleReturn', { orders: { customerId: parentId } }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
      },
    );
  }

  getCustomerSummary(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        const orders = await this.core.rows('Order', principal, { customerId: id }, transaction);
        const purchases = await this.core.rows(
          'Purchase',
          principal,
          { id: { in: [] } },
          transaction,
        );

        return {
          orders: orders.length,
          completedSales: sum(
            orders.filter((row) => row.status === 'COMPLETED'),
            'totalAmount',
          ),
          purchases: purchases.length,
          completedPurchases: sum(
            purchases.filter((row) => row.status === 'COMPLETED'),
            'totalAmount',
          ),
        };
      },
    );
  }

  updateCustomerStatus(principal: Principal, id: string, body: Dto.UpdateCustomerStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'customers.updateCustomerStatus',
          resource: 'Customer',
          model: 'Customer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Customer']!;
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

  listCustomerOrders(principal: Principal, id: string, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;
        const id = params.id!;
        const parentId = id ?? params.branchId!;
        const parent = model;

        await this.core.get(parent, parentId, principal, transaction);
        const [linkedModel, filter] = ['Order', { customerId: parentId }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
      },
    );
  }

  getCustomer(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateCustomer(principal: Principal, id: string, body: Dto.UpdateCustomerDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'customers.updateCustomer', resource: 'Customer', model: 'Customer' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Customer']!;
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
