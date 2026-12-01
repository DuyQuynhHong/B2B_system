import { Injectable } from '@nestjs/common';
import { CsvService } from '../../../common/csv/csv.service.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { MODEL_METADATA } from '../../retail/model-metadata.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, UploadedAsset } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  object,
  sum,
  text,
  validate,
} from '../../retail/retail.validation.js';
import * as Dto from './products.dto.js';
import * as Queries from './products.query.dto.js';
import { catalogStockLocation, productStockIds, stockLocations } from '../catalog-stock.js';

@Injectable()
export class ProductsService {
  constructor(
    private readonly csv: CsvService,
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  lookupProduct(principal: Principal, query: Queries.ProductQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('Product', principal, query, { status: 'ACTIVE' }, transaction);
      },
    );
  }

  importProducts(principal: Principal, body: Dto.ImportProductsDto, file?: UploadedAsset) {
    return this.transactions.run(
      principal,
      { body, file },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'products.importProducts', resource: 'Product', model: 'Product' },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const resource = RESOURCES['Product']!;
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

          created.push(await this.catalogRules.create('Product', input, principal, transaction));
        }

        return { imported: created.length, data: created };
      },
    );
  }

  exportProducts(principal: Principal, query: Queries.ProductQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Product']!;
        const model = resource.model;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listProducts(principal: Principal, query: Queries.ListProductsQueryDto) {
    const { branchId, warehouseId, stockFilter, ...filters } = query;

    return this.transactions.run(
      principal,
      { query: filters },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, query } = context;
        const location = await catalogStockLocation(this.core, principal, transaction, {
          branchId,
          warehouseId,
        });
        const ids = stockFilter
          ? await productStockIds(transaction, principal.businessId, location, stockFilter)
          : undefined;
        const stockFilterWhere = ids
          ? { id: stockFilter === 'OUT' ? { notIn: ids } : { in: ids } }
          : {};
        const result = (await this.core.list(
          'Product',
          principal,
          query,
          stockFilterWhere,
          transaction,
        )) as PaginatedResult<Row>;

        if (!result.data.length) {
          return result;
        }

        const inventory = await transaction.inventory.findMany({
          where: {
            businessId: principal.businessId,
            warehouseId: location.warehouseId,
            ...(location.branchId ? { warehouses: { branchId: location.branchId } } : {}),
            productId: { in: result.data.map((product) => text(product, 'id')) },
          },
          select: { productId: true, quantity: true, averageCost: true },
        });
        const byProduct = new Map<string, typeof inventory>();

        for (const row of inventory) {
          const rows = byProduct.get(row.productId) ?? [];

          rows.push(row);
          byProduct.set(row.productId, rows);
        }

        const data = result.data.map((product) => {
          const rows = byProduct.get(text(product, 'id')) ?? [];
          const stockedRows = rows.filter((row) => row.quantity.gt(0));
          const stockedQuantity = sum(stockedRows, 'quantity');
          const stockedValue = stockedRows.reduce(
            (value, row) => value.plus(row.quantity.mul(row.averageCost)),
            decimal(0),
          );

          return {
            ...product,
            stock: sum(rows, 'quantity'),
            averageCost: stockedQuantity.gt(0)
              ? stockedValue.div(stockedQuantity).toDecimalPlaces(4)
              : null,
          };
        });

        return new PaginatedResult(data, result.meta);
      },
    );
  }

  createProduct(principal: Principal, body: Dto.CreateProductDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'products.createProduct', resource: 'Product', model: 'Product' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        const { status, ...fields } = body;
        const statusData = this.catalogRules.catalogStatusForSave(
          'Product',
          status,
          'ACTIVE',
          principal,
        );
        const product = await this.catalogRules.create('Product', fields, principal, transaction);

        if (status === undefined || status === product.status) {
          return product;
        }

        return this.core.safe(
          await this.core
            .model('Product', transaction)
            .update({ where: { id: product.id }, data: statusData }),
        );
      },
    );
  }

  listProductStockByWarehouse(principal: Principal, id: string, query: Queries.InventoryQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;

        await this.core.get('Product', id!, principal, transaction);
        await this.core.rows('Inventory', principal, { productId: id }, transaction);

        return this.core.list('Inventory', principal, query, { productId: id }, transaction);
      },
    );
  }

  listProductStockByBranch(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.get('Product', id!, principal, transaction);
        const rows = await this.core.rows('Inventory', principal, { productId: id }, transaction);
        const groups = new Map<string, Row>();

        for (const row of rows) {
          const warehouse = await this.core.get(
            'Warehouse',
            text(row, 'warehouseId'),
            principal,
            transaction,
          );
          const key = String(warehouse.branchId ?? 'CENTRAL');
          const group = groups.get(key) ?? {
            branchId: warehouse.branchId,
            quantity: decimal(0),
            reservedQuantity: decimal(0),
          };

          group.quantity = decimal(group.quantity).plus(decimal(row.quantity));
          group.reservedQuantity = decimal(group.reservedQuantity).plus(
            decimal(row.reservedQuantity),
          );
          groups.set(key, group);
        }

        return [...groups.values()];
      },
    );
  }

  listProductStockHistory(
    principal: Principal,
    id: string,
    query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;

        await this.core.get('Product', id!, principal, transaction);
        await this.core.rows('InventoryTransaction', principal, { productId: id }, transaction);

        return this.core.list(
          'InventoryTransaction',
          principal,
          query,
          { productId: id },
          transaction,
        );
      },
    );
  }

  updateProductStatus(principal: Principal, id: string, body: Dto.UpdateProductStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'products.updateProductStatus', resource: 'Product', model: 'Product' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Product']!;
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

  uploadProductImage(
    principal: Principal,
    id: string,
    body: Dto.UploadProductImageDto,
    file?: UploadedAsset,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body, file },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'products.uploadProductImage', resource: 'Product', model: 'Product' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        await this.core.reference('Product', id!, principal, transaction);
        allow(body, ['url', 'sortOrder']);
        let url = body.url;

        if (context.file) {
          const buffer = context.file.buffer;
          const type = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            ? 'image/png'
            : buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255
              ? 'image/jpeg'
              : buffer.toString('ascii', 0, 4) === 'RIFF' &&
                  buffer.toString('ascii', 8, 12) === 'WEBP'
                ? 'image/webp'
                : null;

          if (!type || buffer.length > 5 * 1024 * 1024) {
            invalid('Only PNG, JPEG or WebP images up to 5 MB are accepted');
          }

          url = `data:${type};base64,${buffer.toString('base64')}`;
        } else if (typeof url !== 'string' || url.length > 2048 || !/^https?:\/\//i.test(url)) {
          invalid('Provide a file or an HTTP(S) image url');
        }

        const image = await transaction.productImage.create({
          data: {
            businessId: principal.businessId,
            productId: id!,
            url: url as string,
            sortOrder: this.core.integer(body.sortOrder ?? 0, 0, 10000, 'sortOrder'),
          },
        });

        if (image.sortOrder === 0) {
          await transaction.product.update({ where: { id }, data: { imageUrl: image.url } });
        }

        return image;
      },
    );
  }

  getProductStockLocations(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (_, transaction) => {
        await this.core.get('Product', id, principal, transaction);
        const rows = await transaction.inventory.findMany({
          where: { ...this.core.scope('Inventory', principal), productId: id },
          select: {
            warehouseId: true,
            quantity: true,
            reservedQuantity: true,
            warehouses: { select: { status: true, isDamagedWarehouse: true } },
          },
        });

        return stockLocations(
          transaction,
          principal,
          rows.map((row) => {
            const available = row.quantity.minus(row.reservedQuantity);

            return {
              id: row.warehouseId,
              stock: row.quantity,
              available:
                row.warehouses.status === 'ACTIVE' &&
                !row.warehouses.isDamagedWarehouse &&
                available.gt(0)
                  ? available
                  : decimal(0),
            };
          }),
        );
      },
    );
  }

  getProductStock(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.get('Product', id!, principal, transaction);
        const rows = await this.core.rows('Inventory', principal, { productId: id }, transaction);

        return {
          productId: id,
          quantity: sum(rows, 'quantity'),
          reservedQuantity: sum(rows, 'reservedQuantity'),
          availableQuantity: sum(rows, 'quantity').minus(sum(rows, 'reservedQuantity')),
        };
      },
    );
  }

  getProduct(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'CATALOG' },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Product']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateProduct(principal: Principal, id: string, body: Dto.UpdateProductDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'products.updateProduct', resource: 'Product', model: 'Product' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Product']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);
        const { status, ...fields } = body;
        const data = {
          ...validate(model, fields, resource.fields),
          ...this.catalogRules.catalogStatusForSave('Product', status, row.status, principal),
        };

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

  deleteProductImage(
    principal: Principal,
    id: string,
    imageId: string,
    body: Dto.DeleteProductImageDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id, imageId }, body },
      {
        write: true,
        feature: 'CATALOG',
        audit: { action: 'products.deleteProductImage', resource: 'Product', model: 'Product' },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.reference('Product', id!, principal, transaction);
        await this.core.child(
          'ProductImage',
          params.imageId!,
          'productId',
          id!,
          principal,
          transaction,
        );
        await transaction.productImage.deleteMany({
          where: { businessId: principal.businessId, productId: id, id: params.imageId! },
        });
        const first = await transaction.productImage.findFirst({
          where: { businessId: principal.businessId, productId: id },
          orderBy: { sortOrder: 'asc' },
        });

        await transaction.product.update({ where: { id }, data: { imageUrl: first?.url ?? null } });

        return { deleted: true };
      },
    );
  }
}
