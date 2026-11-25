import { Injectable } from '@nestjs/common';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, Transaction } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  object,
  positive,
  uuid,
  validate,
} from '../../retail/retail.validation.js';
import * as Dto from './combos.dto.js';
import * as Queries from './combos.query.dto.js';

@Injectable()
export class CombosService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  private async recalculatePurchasePrice(
    businessId: string,
    comboId: string,
    transaction: Transaction,
  ) {
    const items = await transaction.comboItem.findMany({
      where: { businessId, comboId },
    });
    const products = await transaction.product.findMany({
      where: {
        businessId,
        id: { in: items.map((item) => item.productId) },
      },
      select: { id: true, purchasePrice: true },
    });
    const purchasePrice = items.reduce((total, item) => {
      const product = products.find((candidate) => candidate.id === item.productId);

      return product
        ? total.plus(decimal(product.purchasePrice).mul(decimal(item.quantity)))
        : total;
    }, decimal(0));

    await transaction.combo.update({
      where: { id: comboId },
      data: { purchasePrice },
    });

    return purchasePrice;
  }

  exportCombos(principal: Principal, query: Queries.ComboQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Combo']!;
        const model = resource.model;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listCombos(principal: Principal, query: Queries.ComboQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Combo']!;
        const model = resource.model;

        const result = (await this.core.list(
          model,
          principal,
          query,
          {},
          transaction,
        )) as PaginatedResult<Row>;
        const counts = await transaction.comboItem.groupBy({
          by: ['comboId'],
          where: {
            businessId: principal.businessId,
            comboId: { in: result.data.map(({ id }) => String(id)) },
          },
          _count: { id: true },
        });
        const byCombo = new Map(counts.map(({ comboId, _count }) => [comboId, _count.id]));

        return new PaginatedResult(
          result.data.map((combo) => ({ ...combo, itemCount: byCombo.get(String(combo.id)) ?? 0 })),
          result.meta,
        );
      },
    );
  }

  createCombo(principal: Principal, body: Dto.CreateComboDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.createCombo', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('Combo', body, principal, transaction);
      },
    );
  }

  getComboAvailability(principal: Principal, id: string, query: Queries.ComboAvailabilityQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;

        await this.core.reference('Combo', id!, principal, transaction);
        const warehouseId = uuid(query.warehouseId, 'warehouseId');

        await this.core.reference('Warehouse', warehouseId, principal, transaction);
        const items = await transaction.comboItem.findMany({
          where: { businessId: principal.businessId, comboId: id },
        });
        let available: number | null = null;

        for (const item of items) {
          const inventory = await this.core.stock(
            principal,
            warehouseId,
            item.productId,
            transaction,
          );
          const quantity = Math.max(
            0,
            inventory.quantity
              .minus(inventory.reservedQuantity)
              .div(item.quantity)
              .floor()
              .toNumber(),
          );

          available = quantity;
        }

        return { comboId: id, warehouseId, available: available ?? 0 };
      },
    );
  }

  updateComboStatus(principal: Principal, id: string, body: Dto.UpdateComboStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.updateComboStatus', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Combo']!;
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

  replaceComboItems(principal: Principal, id: string, body: Dto.ReplaceComboItemsDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.replaceComboItems', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        await this.core.reference('Combo', id!, principal, transaction);
        allow(body, ['items']);

        if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) {
          invalid('items must contain 1 to 100 products');
        }

        await transaction.comboItem.deleteMany({
          where: { businessId: principal.businessId, comboId: id },
        });

        for (const item of body.items as unknown[]) {
          await this.catalogRules.comboItem(id!, object(item), principal, transaction);
        }

        await this.recalculatePurchasePrice(principal.businessId, id, transaction);

        return transaction.comboItem.findMany({
          where: { businessId: principal.businessId, comboId: id },
        });
      },
    );
  }

  addComboItem(principal: Principal, id: string, body: Dto.AddComboItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.addComboItem', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        await this.core.reference('Combo', id!, principal, transaction);

        const item = await this.catalogRules.comboItem(id!, body, principal, transaction);

        await this.recalculatePurchasePrice(principal.businessId, id, transaction);

        return item;
      },
    );
  }

  getCombo(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Combo']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        row.items = await transaction.comboItem.findMany({
          where: { businessId: principal.businessId, comboId: id },
        });

        return this.core.safe(row);
      },
    );
  }

  updateCombo(principal: Principal, id: string, body: Dto.UpdateComboDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.updateCombo', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Combo']!;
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

  updateComboItem(principal: Principal, id: string, itemId: string, body: Dto.UpdateComboItemDto) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.updateComboItem', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        await this.core.reference('Combo', id!, principal, transaction);
        await this.core.child('ComboItem', params.itemId!, 'comboId', id!, principal, transaction);
        const data = validate('ComboItem', body, ['quantity'], ['quantity']);

        positive(data.quantity, 'quantity');

        const item = await this.core
          .model('ComboItem', transaction)
          .update({ where: { id: params.itemId! }, data });

        await this.recalculatePurchasePrice(principal.businessId, id, transaction);

        return item;
      },
    );
  }

  removeComboItem(principal: Principal, id: string, itemId: string, body: Dto.RemoveComboItemDto) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'combos.removeComboItem', resource: 'Combo', model: 'Combo' },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.reference('Combo', id!, principal, transaction);
        await this.core.child('ComboItem', params.itemId!, 'comboId', id!, principal, transaction);
        await transaction.comboItem.deleteMany({
          where: { id: params.itemId!, businessId: principal.businessId },
        });
        await this.recalculatePurchasePrice(principal.businessId, id, transaction);

        return { deleted: true };
      },
    );
  }
}
