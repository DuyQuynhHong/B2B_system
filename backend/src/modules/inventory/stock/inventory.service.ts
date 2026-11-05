import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { productSummarySelect } from '../../catalog/shared/responses/product-summary.response.js';
import { WarehouseService } from '../warehouse/warehouse.service.js';
import {
  AvailabilityDto,
  InventoryQueryDto,
  InventoryTransactionsQueryDto,
} from './inventory.dto.js';

const productSelect = (warehouseId: string) =>
  ({
    ...productSummarySelect,
    updated_at: true,
    inventory: {
      where: { warehouse_id: warehouseId },
      select: { quantity: true, reserved_quantity: true, updated_at: true },
    },
  }) satisfies Prisma.productsSelect;

type StockProduct = Prisma.productsGetPayload<{ select: ReturnType<typeof productSelect> }>;
const mapStock = (row: StockProduct) => {
  const stock = row.inventory[0];
  const quantity = stock?.quantity ?? new Prisma.Decimal(0);
  const reserved = stock?.reserved_quantity ?? new Prisma.Decimal(0);

  return {
    product: { id: row.id, code: row.code, name: row.name, unit: row.unit },
    quantity: quantity.toFixed(3),
    reservedQuantity: reserved.toFixed(3),
    availableQuantity: quantity.minus(reserved).toFixed(3),
    updatedAt: (stock?.updated_at ?? row.updated_at).toISOString(),
  };
};

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly warehouses: WarehouseService,
  ) {}

  async list(query: InventoryQueryDto) {
    const warehouse = await this.warehouses.getDefault();
    const where: Prisma.productsWhereInput = {
      ...(query.categoryId ? { category_id: query.categoryId } : {}),
      ...(query.keyword
        ? {
            OR: [
              { code: { contains: query.keyword, mode: 'insensitive' } },
              { name: { contains: query.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.lowStock
        ? {
            AND: [
              {
                OR: [
                  { inventory: { none: { warehouse_id: warehouse.id } } },
                  {
                    inventory: {
                      some: {
                        warehouse_id: warehouse.id,
                        quantity: { lte: this.prisma.inventory.fields.reserved_quantity },
                      },
                    },
                  },
                ],
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.products.findMany({
        where,
        select: productSelect(warehouse.id),
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.products.count({ where }),
    ]);

    return paginate(rows.map(mapStock), total, query.page, query.limit);
  }

  async get(productId: string) {
    const warehouse = await this.warehouses.getDefault();
    const product = await this.prisma.products.findUnique({
      where: { id: productId },
      select: productSelect(warehouse.id),
    });

    if (!product) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
    }

    return mapStock(product);
  }

  async checkAvailability(dto: AvailabilityDto) {
    const warehouse = await this.warehouses.getActive();
    const ids = dto.items.map((item) => item.productId.toLowerCase());

    if (new Set(ids).size !== ids.length) {
      throw badRequest(
        'INVENTORY_DUPLICATE_PRODUCT',
        'A product may appear only once per availability request',
      );
    }

    const products = await this.prisma.products.findMany({
      where: { id: { in: ids } },
      select: { ...productSelect(warehouse.id), status: true },
    });
    const byId = new Map(products.map((product) => [product.id, product]));

    return dto.items.map((item) => {
      const product = byId.get(item.productId.toLowerCase());

      if (!product) {
        throw notFound('PRODUCT_NOT_FOUND', 'One or more requested products were not found');
      }

      if (product.status !== 'ACTIVE') {
        throw conflict('PRODUCT_INACTIVE', 'All requested products must be active');
      }

      const stock = mapStock(product);
      const requested = new Prisma.Decimal(item.quantity);
      const shortage = Prisma.Decimal.max(0, requested.minus(stock.availableQuantity));

      return {
        productId: product.id,
        requestedQuantity: requested.toFixed(3),
        quantity: stock.quantity,
        reservedQuantity: stock.reservedQuantity,
        availableQuantity: stock.availableQuantity,
        shortageQuantity: shortage.toFixed(3),
        sufficient: shortage.isZero(),
      };
    });
  }

  async transactions(query: InventoryTransactionsQueryDto) {
    const warehouse = await this.warehouses.getDefault();
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime()))) {
      throw badRequest('INVENTORY_INVALID_DATE', 'from and to must be valid dates or timestamps');
    }

    const wholeDay = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to);
    const end = to && wholeDay ? new Date(to.getTime() + 86400000) : to;

    if (from && end && (wholeDay ? from >= end : from > end)) {
      throw badRequest('INVENTORY_INVALID_DATE_RANGE', 'from must be on or before to');
    }

    const where: Prisma.inventory_transactionsWhereInput = {
      warehouse_id: warehouse.id,
      product_id: query.productId,
      type: query.type,
      reference_type: query.referenceType,
      reference_id: query.referenceId,
      ...(from || end
        ? {
            created_at: {
              ...(from ? { gte: from } : {}),
              ...(end ? (wholeDay ? { lt: end } : { lte: end }) : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.inventory_transactions.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.inventory_transactions.count({ where }),
    ]);

    return paginate(
      rows.map((row) => ({
        id: row.id,
        productId: row.product_id,
        type: row.type,
        quantity: row.quantity.toFixed(3),
        referenceType: row.reference_type,
        referenceId: row.reference_id,
        note: row.note,
        createdBy: row.created_by,
        createdAt: row.created_at.toISOString(),
      })),
      total,
      query.page,
      query.limit,
    );
  }
}
