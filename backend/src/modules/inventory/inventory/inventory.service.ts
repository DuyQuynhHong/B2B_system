import { Injectable } from '@nestjs/common';
import { PaginatedResult, paginate, type PageMeta } from '../../../common/paginated-result.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { allow, decimal, invalid, object, positive, uuid } from '../../retail/retail.validation.js';
import * as Dto from './inventory.dto.js';
import * as Queries from './inventory.query.dto.js';

@Injectable()
export class InventoryService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
  ) {}

  checkAvailability(principal: Principal, body: Dto.CheckAvailabilityDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'INVENTORY',
        audit: { action: 'inventory.checkAvailability', resource: 'Inventory', model: 'Inventory' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        allow(body, ['warehouseId', 'items']);
        const warehouseId = uuid(body.warehouseId, 'warehouseId');

        if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) {
          invalid('items must contain 1 to 100 products');
        }

        const quantities = new Map<string, ReturnType<typeof decimal>>();

        for (const raw of body.items as unknown[]) {
          const item = object(raw);

          allow(item, ['productId', 'quantity']);
          const productId = uuid(item.productId, 'productId');
          const quantity = positive(item.quantity, 'quantity');

          quantities.set(productId, (quantities.get(productId) ?? decimal(0)).plus(quantity));
        }

        const items: Row[] = [];

        for (const [productId, requested] of quantities) {
          const inventory = await this.core.stock(principal, warehouseId, productId, transaction);
          const available = inventory.quantity.minus(inventory.reservedQuantity);

          items.push({ productId, requested, available, sufficient: available.gte(requested) });
        }

        return { warehouseId, available: items.every((item) => item.sufficient), items };
      },
    );
  }

  listOutOfStock(principal: Principal, query: Queries.InventoryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const rows = (await this.core.list(
          'Inventory',
          principal,
          query,
          {},
          transaction,
          true,
        )) as Row[];
        const filtered = rows.filter((row) => {
          const available = decimal(row.quantity).minus(decimal(row.reservedQuantity));

          return available.lte(0);
        });
        const page = this.core.integer(query.page ?? 1, 1, 1000000, 'page');
        const limit = this.core.integer(query.limit ?? 20, 1, 100, 'limit');

        return paginate(
          filtered.slice((page - 1) * limit, page * limit),
          filtered.length,
          page,
          limit,
        );
      },
    );
  }

  listInventoryTransactions(principal: Principal, query: Queries.InventoryTransactionQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('InventoryTransaction', principal, query, {}, transaction);
      },
    );
  }

  listLowStock(principal: Principal, query: Queries.InventoryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;
        const rows = (await this.core.list(
          'Inventory',
          principal,
          query,
          {},
          transaction,
          true,
        )) as Row[];
        const filtered = rows.filter((row) => {
          const available = decimal(row.quantity).minus(decimal(row.reservedQuantity));

          return available.gt(0) && available.lte(decimal(row.reorderLevel));
        });
        const page = this.core.integer(query.page ?? 1, 1, 1000000, 'page');
        const limit = this.core.integer(query.limit ?? 20, 1, 100, 'limit');

        return paginate(
          filtered.slice((page - 1) * limit, page * limit),
          filtered.length,
          page,
          limit,
        );
      },
    );
  }

  exportInventory(principal: Principal, query: Queries.InventoryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.csv(
          'Inventory',
          (await this.core.list('Inventory', principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listInventory(principal: Principal, query: Queries.InventoryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query } = context;

        const page = (await this.core.list('Inventory', principal, query, {}, transaction)) as {
          data: Row[];
          meta: PageMeta;
        };

        if (!page.data.length) {
          return new PaginatedResult(page.data, page.meta);
        }

        const products = await transaction.product.findMany({
          where: {
            businessId: principal.businessId,
            id: { in: page.data.map((row) => String(row.productId)) },
          },
          select: { id: true, name: true, code: true },
        });
        const warehouses = await transaction.warehouse.findMany({
          where: {
            businessId: principal.businessId,
            id: { in: page.data.map((row) => String(row.warehouseId)) },
          },
          select: { id: true, name: true },
        });
        const productById = new Map(products.map((product) => [product.id, product]));
        const warehouseById = new Map(
          warehouses.map((warehouse) => [warehouse.id, warehouse.name]),
        );

        return new PaginatedResult(
          page.data.map((row) => {
            const product = productById.get(String(row.productId));

            return {
              ...row,
              productCode: product?.code ?? null,
              productName: product?.name ?? null,
              warehouseName: warehouseById.get(String(row.warehouseId)) ?? null,
            };
          }),
          page.meta,
        );
      },
    );
  }

  getProductStockCard(
    principal: Principal,
    productId: string,
    query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { productId }, query },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, query, params } = context;

        await this.core.get('Product', params.productId!, principal, transaction);

        return this.core.list(
          'InventoryTransaction',
          principal,
          query,
          { productId: params.productId! },
          transaction,
        );
      },
    );
  }

  getInventoryTransaction(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, params } = context;

        return this.core.get('InventoryTransaction', params.id!, principal, transaction);
      },
    );
  }

  getWarehouseProductStock(principal: Principal, warehouseId: string, productId: string) {
    return this.transactions.run(
      principal,
      { params: { warehouseId, productId } },
      { write: false, feature: 'INVENTORY' },
      async (context, transaction) => {
        const { principal, params } = context;
        const warehouseId = uuid(params.warehouseId!);
        const productId = uuid(params.productId!);

        await this.core.get('Warehouse', warehouseId, principal, transaction);
        await this.core.get('Product', productId, principal, transaction);
        const inventory = await transaction.inventory.findFirst({
          where: { businessId: principal.businessId, warehouseId, productId },
        });

        return inventory
          ? {
              ...inventory,
              availableQuantity: inventory.quantity.minus(inventory.reservedQuantity),
            }
          : {
              warehouseId,
              productId,
              quantity: '0',
              reservedQuantity: '0',
              availableQuantity: '0',
              averageCost: '0',
            };
      },
    );
  }
}
