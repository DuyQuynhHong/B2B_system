import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import { dateRange } from '../sales/shared/sales-references.js';
import { SalesDecimal as Decimal } from '../sales/shared/sales-calculation.js';
import { readReceivables } from '../billing/invoices/receivables.js';
import { WarehouseService } from '../inventory/warehouse/warehouse.service.js';
import { mapStock, productSelect } from '../inventory/stock/inventory.mapper.js';
import {
  DashboardQueryDto,
  InventoryReportQueryDto,
  PurchasesReportQueryDto,
  ReceivablesReportQueryDto,
  SalesReportQueryDto,
} from './report.dto.js';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly warehouses: WarehouseService,
  ) {}

  sales(query: SalesReportQueryDto) {
    return this.read(async (tx) => {
      const orders = await tx.sales_orders.findMany({
        where: {
          customer_id: query.customerId,
          status: { notIn: ['DRAFT', 'CANCELLED'] },
          order_date: dateRange(query.fromDate, query.toDate),
          ...(query.productId
            ? { sale_order_items: { some: { product_id: query.productId } } }
            : {}),
        },
        include: {
          sale_order_items: { where: query.productId ? { product_id: query.productId } : {} },
        },
      });
      const rows = new Map<
        string,
        { period: string; orderCount: number; amount: InstanceType<typeof Decimal> }
      >();
      let totalAmount = new Decimal(0);

      for (const order of orders) {
        const period = order.order_date.toISOString().slice(0, query.groupBy === 'month' ? 7 : 10);
        const amount = query.productId
          ? order.sale_order_items.reduce(
              (sum, item) => sum.plus(item.total_amount),
              new Decimal(0),
            )
          : new Decimal(order.total_amount);
        const row = rows.get(period) ?? { period, orderCount: 0, amount: new Decimal(0) };

        row.orderCount += 1;
        row.amount = row.amount.plus(amount);
        rows.set(period, row);
        totalAmount = totalAmount.plus(amount);
      }

      return {
        totalOrders: orders.length,
        totalAmount: totalAmount.toFixed(4),
        rows: [...rows.values()]
          .sort((a, b) => a.period.localeCompare(b.period))
          .map((row) => ({ ...row, amount: row.amount.toFixed(4) })),
      };
    });
  }

  purchases(query: PurchasesReportQueryDto) {
    return this.read(async (tx) => {
      const orders = await tx.import_orders.findMany({
        where: {
          supplier_id: query.supplierId,
          status: { in: ['APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED'] },
          order_date: dateRange(query.fromDate, query.toDate),
          ...(query.productId
            ? { import_order_items: { some: { product_id: query.productId } } }
            : {}),
        },
        include: {
          import_order_items: { where: query.productId ? { product_id: query.productId } : {} },
        },
      });
      let amount = new Decimal(0);
      let received = new Decimal(0);

      for (const order of orders) {
        amount = amount.plus(
          query.productId
            ? order.import_order_items.reduce(
                (sum, item) => sum.plus(item.total_amount),
                new Decimal(0),
              )
            : order.total_amount,
        );
        received = order.import_order_items.reduce(
          (sum, item) => sum.plus(item.received_quantity),
          received,
        );
      }

      return {
        totalOrders: orders.length,
        orderedAmount: amount.toFixed(4),
        receivedQuantity: received.toFixed(3),
      };
    });
  }

  inventory(query: InventoryReportQueryDto) {
    return this.read(async (tx) => {
      const warehouse = await this.warehouses.getDefault(tx);
      const products = await tx.products.findMany({
        where: { category_id: query.categoryId },
        select: productSelect(warehouse.id),
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      const items = products
        .map(mapStock)
        .filter((item) => !query.lowStock || new Decimal(item.availableQuantity).lte(0));

      return {
        totalProducts: items.length,
        totalQuantity: items
          .reduce((sum, item) => sum.plus(item.quantity), new Decimal(0))
          .toFixed(3),
        totalReservedQuantity: items
          .reduce((sum, item) => sum.plus(item.reservedQuantity), new Decimal(0))
          .toFixed(3),
        items,
      };
    });
  }

  receivables(query: ReceivablesReportQueryDto) {
    return this.read((tx) => readReceivables(tx, query));
  }

  overview(query: DashboardQueryDto) {
    return this.read(async (tx) => {
      const orders = await tx.sales_orders.aggregate({
        where: {
          status: { notIn: ['DRAFT', 'CANCELLED'] },
          order_date: dateRange(query.fromDate, query.toDate),
        },
        _count: true,
        _sum: { total_amount: true },
      });
      const receivables = await readReceivables(tx);
      const warehouse = await this.warehouses.getDefault(tx);
      const products = await tx.products.findMany({
        where: { status: 'ACTIVE' },
        select: productSelect(warehouse.id),
      });
      const pendingApprovals = await tx.approval_requests.count({ where: { status: 'PENDING' } });
      const pendingDeliveries = await tx.deliveries.count({
        where: { status: { in: ['PENDING', 'PREPARING', 'SHIPPED', 'FAILED'] } },
      });

      return {
        salesOrderCount: orders._count,
        salesAmount: orders._sum.total_amount?.toFixed(4) ?? '0.0000',
        outstandingReceivable: receivables.totalReceivable,
        overdueReceivable: receivables.overdueReceivable,
        lowStockProductCount: products
          .map(mapStock)
          .filter((item) => new Decimal(item.availableQuantity).lte(0)).length,
        pendingApprovals,
        pendingDeliveries,
      };
    });
  }

  private read<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(operation, {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 30000,
    });
  }
}
