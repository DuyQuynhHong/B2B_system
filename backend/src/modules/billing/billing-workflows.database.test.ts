import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { businessDate } from '../../common/request-validation.js';
import { PrismaService } from '../../database/prisma.service.js';
import { PrismaWriteService } from '../../database/prisma-write.service.js';
import { WarehouseService } from '../inventory/warehouse/warehouse.service.js';
import { OrderStockService } from '../inventory/stock-reservations/order-stock.service.js';
import { StockAdjustmentsService } from '../inventory/stock-adjustments/stock-adjustments.service.js';
import { StockAdjustmentsQueryDto } from '../inventory/stock-adjustments/stock-adjustment.dto.js';
import { SaleReturnsService } from '../fulfillment/sale-returns/sale-returns.service.js';
import { SaleReturnsQueryDto } from '../fulfillment/sale-returns/sale-return.dto.js';
import { ApprovalRequestsService } from '../approvals/approval-requests.service.js';
import { DeliveriesService } from '../fulfillment/deliveries/deliveries.service.js';
import { SalesOrdersService } from '../sales/sales-orders/sales-orders.service.js';
import { SalesPricingService } from '../sales/shared/sales-pricing.service.js';
import { PricingResolveService } from '../pricing/resolve/pricing-resolve.service.js';
import { calculateSales, SalesDecimal as Decimal } from '../sales/shared/sales-calculation.js';
import { ImportOrdersService } from '../procurement/import-orders/import-orders.service.js';
import { ProductReceiptsService } from '../procurement/product-receipts/product-receipts.service.js';
import { CustomersRepository } from '../crm/customers/customers.repository.js';
import { ReportsService } from '../reporting/reports.service.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { InvoicesQueryDto } from './invoices/invoice.dto.js';

const status = (expected: number) => (error: unknown) =>
  error instanceof HttpException && error.getStatus() === expected;

test(
  'PostgreSQL: counts, approvals, partial deliveries, returns, invoices, reports, races and rollback',
  {
    skip: process.env.RUN_DATABASE_TESTS !== '1',
    timeout: 180000,
  },
  async () => {
    const prisma = new PrismaService(new ConfigService({ DATABASE_URL: process.env.DATABASE_URL }));
    const tag = 'BILL-' + randomUUID().slice(0, 8);
    const categoryId = randomUUID();
    const customerId = randomUUID();
    const addressId = randomUUID();
    const contactId = randomUUID();
    const supplierId = randomUUID();
    const a = randomUUID();
    const b = randomUUID();
    const products = [a, b];
    const sales = randomUUID();
    const warehouseUser = randomUUID();
    const manager = randomUUID();
    const users = [sales, warehouseUser, manager];
    const orderIds: string[] = [];
    const importIds: string[] = [];
    let ownedWarehouseId: string | undefined;
    const day = (offset: number) =>
      new Date(businessDate().getTime() + offset * 86400000).toISOString().slice(0, 10);

    await prisma.$connect();

    try {
      if (!(await prisma.warehouses.count())) {
        ownedWarehouseId = randomUUID();
        await prisma.warehouses.create({
          data: { id: ownedWarehouseId, code: tag, name: tag, address: 'Test fixture' },
        });
      }

      const warehouses = new WarehouseService(prisma);
      const warehouse = await warehouses.getActive();
      const writes = new PrismaWriteService(prisma);
      const stock = new OrderStockService(warehouses);
      const adjustments = new StockAdjustmentsService(prisma, writes, warehouses, stock);
      const returns = new SaleReturnsService(prisma, writes, warehouses, stock);
      const invoices = new InvoicesService(prisma, writes);
      const approvals = new ApprovalRequestsService(prisma, writes);
      const deliveries = new DeliveriesService(prisma, writes, stock, warehouses);
      const orders = new SalesOrdersService(
        prisma,
        writes,
        new SalesPricingService(new PricingResolveService(prisma)),
        stock,
      );
      const reports = new ReportsService(prisma, warehouses);
      const imports = new ImportOrdersService(prisma);
      const receipts = new ProductReceiptsService(prisma, warehouses);
      const roles = ['SALES', 'WAREHOUSE', 'MANAGER'] as const;

      await prisma.users.createMany({
        data: users.map((id, i) => ({
          id,
          username: tag + i,
          email: tag + i + '@example.test',
          full_name: tag,
          role: roles[i]!,
          password_hash: 'unusable-test-fixture',
        })),
      });
      await prisma.product_categories.create({ data: { id: categoryId, name: tag } });
      await prisma.products.createMany({
        data: products.map((id, i) => ({
          id,
          code: tag + i,
          name: tag + i,
          category_id: categoryId,
          unit: 'pcs',
          base_price: '100.1234',
        })),
      });
      await prisma.customers.create({ data: { id: customerId, code: tag, name: tag } });
      await prisma.customer_addresses.create({
        data: { id: addressId, customer_id: customerId, address: 'Test fixture' },
      });
      await prisma.customer_contacts.create({
        data: { id: contactId, customer_id: customerId, name: tag },
      });
      await prisma.suppliers.create({ data: { id: supplierId, code: tag, name: tag } });

      for (const productId of products) {
        await prisma.inventory.create({
          data: { warehouse_id: warehouse.id, product_id: productId, quantity: '100' },
        });
        await prisma.inventory_transactions.create({
          data: {
            warehouse_id: warehouse.id,
            product_id: productId,
            quantity: '100',
            type: 'RECEIPT',
            created_by: warehouseUser,
            reference_type: 'TEST_OPENING',
            reference_id: productId,
          },
        });
      }

      const stockWhere = (productId: string) => ({
        warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: productId },
      });
      const stockQuantity = async (productId: string) =>
        (
          await prisma.inventory.findUniqueOrThrow({ where: stockWhere(productId) })
        ).quantity.toFixed(3);
      const makeOrder = async (quantity = '3') => {
        const calculated = calculateSales([
          { productId: a, quantity, unitPrice: '100.1234', discountPercent: '5', taxPercent: '8' },
          { productId: b, quantity: '2', unitPrice: '0.0001', discountPercent: '50' },
        ]);
        // Persist a deterministic draft snapshot; use the real confirmation, reservation and delivery services below.
        const row = await prisma.sales_orders.create({
          data: {
            code: 'TEST-' + randomUUID().slice(0, 24),
            created_by: sales,
            customer_id: customerId,
            shipping_address_id: addressId,
            order_date: new Date(day(-5)),
            ...calculated.totals,
            sale_order_items: { create: calculated.lines },
          },
          include: { sale_order_items: true },
        });

        orderIds.push(row.id);
        await orders.confirm(row.id, 'FULL_ONLY', sales);

        return row;
      };
      const order = await makeOrder();
      const lineA = order.sale_order_items.find((line) => line.product_id === a)!;
      const lineB = order.sale_order_items.find((line) => line.product_id === b)!;
      const deliver = async (
        items: Array<{ saleOrderItemId: string; quantity: string }>,
        orderId = order.id,
        successful = true,
      ) => {
        const delivery = await deliveries.create(orderId, { deliveryDate: day(-3), items });

        await deliveries.prepare(delivery.id);
        await deliveries.ship(delivery.id, warehouseUser);

        if (successful) {
          await deliveries.deliver(
            delivery.id,
            { receivedBy: 'Buyer', deliveredAt: day(-2) + 'T10:00:00+07:00' },
            { id: manager, role: 'MANAGER' },
          );
        } else {
          await deliveries.fail(delivery.id, 'Customer absent', { id: manager, role: 'MANAGER' });
        }

        return delivery;
      };
      const first = await deliver([
        { saleOrderItemId: lineA.id, quantity: '1' },
        { saleOrderItemId: lineB.id, quantity: '1' },
      ]);
      const second = await deliver([
        { saleOrderItemId: lineA.id, quantity: '1' },
        { saleOrderItemId: lineB.id, quantity: '1' },
      ]);
      const third = await deliver([{ saleOrderItemId: lineA.id, quantity: '1' }]);

      assert.equal(await stockQuantity(a), '97.000');
      assert.equal(await stockQuantity(b), '98.000');
      const invoiceDto = { invoiceDate: day(-2), dueDate: day(-1) };
      const competingInvoices = await Promise.allSettled([
        invoices.create(first.id, invoiceDto),
        invoices.create(first.id, invoiceDto),
      ]);

      assert.equal(competingInvoices.filter((result) => result.status === 'fulfilled').length, 1);
      assert.ok(
        competingInvoices.some(
          (result) => result.status === 'rejected' && status(409)(result.reason),
        ),
      );
      const firstInvoice = competingInvoices.find((result) => result.status === 'fulfilled')!.value;
      const secondInvoice = await invoices.create(second.id, invoiceDto);
      const thirdInvoice = await invoices.create(third.id, invoiceDto);
      const sum = [firstInvoice, secondInvoice, thirdInvoice].reduce(
        (total, invoice) => total.plus(invoice.totalAmount),
        new Decimal(0),
      );

      assert.equal(sum.toFixed(4), order.total_amount.toFixed(4));
      await assert.rejects(invoices.update(firstInvoice.id, { dueDate: day(-3) }), status(400));
      await invoices.update(firstInvoice.id, { dueDate: day(-1) });
      assert.equal((await invoices.issue(firstInvoice.id)).status, 'ISSUED');
      await assert.rejects(invoices.issue(firstInvoice.id), status(409));
      await assert.rejects(invoices.update(firstInvoice.id, invoiceDto), status(409));
      await invoices.void(secondInvoice.id, 'Reissue to verify rounding');
      const replacement = await invoices.create(second.id, invoiceDto);

      assert.equal(replacement.totalAmount, secondInvoice.totalAmount);
      assert.equal((await invoices.get(secondInvoice.id)).status, 'VOID');
      await invoices.issue(replacement.id);
      await invoices.issue(thirdInvoice.id);
      const outstanding = await reports.receivables({ customerId });

      assert.equal(outstanding.totalReceivable, order.total_amount.toFixed(4));
      assert.equal(outstanding.overdueReceivable, order.total_amount.toFixed(4));
      const customerBalance = await new CustomersRepository(prisma).getReceivables(customerId);

      assert.equal(customerBalance!.issuedAmount, order.total_amount.toFixed(4));
      assert.equal(customerBalance!.outstandingAmount, outstanding.totalReceivable);
      assert.equal(customerBalance!.invoices.length, 3);
      assert.equal(
        (await reports.receivables({ customerId, asOfDate: day(-3) })).totalReceivable,
        '0.0000',
      );
      const payment = await prisma.payments.create({
        data: {
          code: 'PAY-' + randomUUID().slice(0, 24),
          amount: '1',
          method: 'CASH',
          payment_date: new Date(day(-1) + 'T10:00:00+07:00'),
          status: 'PENDING',
          created_by: manager,
          customer_id: customerId,
          payment_allocations: { create: { invoice_id: firstInvoice.id, amount: '1' } },
        },
      });

      await assert.rejects(invoices.void(firstInvoice.id, 'Has pending allocation'), status(409));
      await prisma.$transaction([
        prisma.payments.update({ where: { id: payment.id }, data: { status: 'COMPLETED' } }),
        prisma.invoices.update({
          where: { id: firstInvoice.id },
          data: { paid_amount: '1', status: 'PARTIALLY_PAID' },
        }),
      ]);
      assert.equal(
        (await reports.receivables({ customerId })).totalReceivable,
        new Decimal(order.total_amount).minus(1).toFixed(4),
      );
      assert.equal(
        (await reports.receivables({ customerId, asOfDate: day(-2) })).totalReceivable,
        order.total_amount.toFixed(4),
      );
      await assert.rejects(invoices.void(firstInvoice.id, 'Has completed payment'), status(409));
      await prisma.$transaction([
        prisma.payments.update({ where: { id: payment.id }, data: { status: 'CANCELLED' } }),
        prisma.invoices.update({
          where: { id: firstInvoice.id },
          data: { paid_amount: '0', status: 'ISSUED' },
        }),
      ]);
      await invoices.void(firstInvoice.id, 'Payment reversed');
      const reissued = await invoices.create(first.id, invoiceDto);

      await invoices.issue(reissued.id);

      const returnDto = {
        salesOrderId: order.id,
        requestedByContactId: contactId,
        reason: 'Goods returned',
        items: [
          { saleOrderItemId: lineA.id, quantity: '1', condition: 'RESALABLE' as const },
          { saleOrderItemId: lineB.id, quantity: '1', condition: 'DAMAGED' as const },
        ],
      };
      const saleReturn = await returns.create(returnDto, sales);

      await assert.rejects(returns.receive(saleReturn.id, warehouseUser), status(409));
      const submitted = await returns.submit(saleReturn.id, undefined, sales);

      await assert.rejects(returns.submit(saleReturn.id, undefined, sales), status(409));
      const competingApprovals = await Promise.allSettled([
        approvals.process(submitted.approval.id, 'APPROVED', undefined, manager),
        approvals.process(submitted.approval.id, 'APPROVED', undefined, manager),
      ]);

      assert.equal(competingApprovals.filter((result) => result.status === 'fulfilled').length, 1);
      const received = await returns.receive(saleReturn.id, warehouseUser);

      assert.equal(received.inventoryChanges.length, 1);
      assert.equal(await stockQuantity(a), '98.000');
      assert.equal(await stockQuantity(b), '98.000');
      await assert.rejects(returns.receive(saleReturn.id, warehouseUser), status(409));
      assert.equal((await returns.complete(saleReturn.id)).status, 'COMPLETED');
      await assert.rejects(returns.cancel(saleReturn.id, 'Too late', sales), status(409));
      assert.equal(
        await prisma.inventory_transactions.count({ where: { reference_id: saleReturn.id } }),
        1,
      );
      const claimDto = {
        ...returnDto,
        items: [{ saleOrderItemId: lineA.id, quantity: '2', condition: 'RESALABLE' as const }],
      };
      const competingReturns = await Promise.allSettled([
        returns.create(claimDto, sales),
        returns.create(claimDto, sales),
      ]);

      assert.equal(competingReturns.filter((result) => result.status === 'fulfilled').length, 1);
      const claim = competingReturns.find((result) => result.status === 'fulfilled')!.value;
      const pendingReturn = await returns.submit(claim.id, undefined, sales);

      await returns.cancel(claim.id, 'Customer kept goods', sales);
      assert.equal(
        (
          await prisma.approval_requests.findUniqueOrThrow({
            where: { id: pendingReturn.approval.id },
          })
        ).status,
        'CANCELLED',
      );
      await assert.rejects(
        approvals.process(pendingReturn.approval.id, 'APPROVED', undefined, manager),
        status(409),
      );
      const failedOrder = await makeOrder('1');
      const failedLine = failedOrder.sale_order_items.find((line) => line.product_id === a)!;
      const failedDelivery = await deliver(
        [{ saleOrderItemId: failedLine.id, quantity: '1' }],
        failedOrder.id,
        false,
      );

      await assert.rejects(invoices.create(failedDelivery.id, invoiceDto), status(409));
      await assert.rejects(
        returns.create(
          {
            ...returnDto,
            salesOrderId: failedOrder.id,
            items: [{ saleOrderItemId: failedLine.id, quantity: '1', condition: 'RESALABLE' }],
          },
          sales,
        ),
        status(409),
      );

      const adjustment = await adjustments.create(
        {
          reason: 'Cycle count',
          items: [
            { productId: a, actualQuantity: '99' },
            { productId: b, actualQuantity: '98' },
          ],
        },
        warehouseUser,
      );

      assert.equal(adjustment.items.find((item) => item.productId === a)!.systemQuantity, '97.000');
      await adjustments.update(adjustment.id, { reason: 'Verified count' });
      const approval = await adjustments.submit(adjustment.id, undefined, warehouseUser);

      await assert.rejects(adjustments.post(adjustment.id, warehouseUser), status(409));
      await approvals.process(approval.approval.id, 'APPROVED', undefined, manager);
      // A foreign-key failure after the inventory update must roll the entire posting back.
      await assert.rejects(adjustments.post(adjustment.id, randomUUID()), status(409));
      assert.equal(await stockQuantity(a), '97.000');
      assert.equal((await adjustments.get(adjustment.id)).status, 'APPROVED');
      const posted = await adjustments.post(adjustment.id, warehouseUser);

      assert.equal(posted.adjustment.status, 'POSTED');
      assert.equal(await stockQuantity(a), '99.000');
      assert.equal(
        await prisma.inventory_transactions.count({ where: { reference_id: adjustment.id } }),
        1,
        'unchanged counts create no zero ledger entries',
      );
      await assert.rejects(adjustments.post(adjustment.id, warehouseUser), status(409));
      const stale = await adjustments.create(
        { reason: 'Old snapshot', items: [{ productId: a, actualQuantity: '100' }] },
        warehouseUser,
      );
      const staleApproval = await adjustments.submit(stale.id, undefined, warehouseUser);

      await approvals.process(staleApproval.approval.id, 'APPROVED', undefined, manager);
      await prisma.inventory.update({
        where: stockWhere(a),
        data: { quantity: { increment: '1' } },
      });
      await assert.rejects(adjustments.post(stale.id, warehouseUser), status(409));
      await adjustments.cancel(stale.id, 'Recount required', warehouseUser);
      const reserved = await adjustments.create(
        { reason: 'Cannot consume reservations', items: [{ productId: b, actualQuantity: '0' }] },
        warehouseUser,
      );
      const reservedApproval = await adjustments.submit(reserved.id, undefined, warehouseUser);

      await approvals.process(reservedApproval.approval.id, 'APPROVED', undefined, manager);
      await assert.rejects(adjustments.post(reserved.id, warehouseUser), status(409));
      const cancelled = await adjustments.create(
        { reason: 'Cancelled approval', items: [{ productId: a, actualQuantity: '100' }] },
        warehouseUser,
      );
      const cancelApproval = await adjustments.submit(cancelled.id, undefined, warehouseUser);

      await approvals.cancel(cancelApproval.approval.id, 'Fix count', {
        id: warehouseUser,
        role: 'WAREHOUSE',
        username: tag,
        sessionId: '',
        accessTokenId: '',
      });
      assert.equal((await adjustments.get(cancelled.id)).status, 'DRAFT');
      await adjustments.update(cancelled.id, { items: [{ productId: a, actualQuantity: '99' }] });
      const nextApproval = await adjustments.submit(cancelled.id, undefined, warehouseUser);

      await approvals.process(nextApproval.approval.id, 'APPROVED', undefined, manager);
      await adjustments.post(cancelled.id, warehouseUser);
      assert.equal(
        (
          await prisma.inventory_transactions.findFirstOrThrow({
            where: { reference_id: cancelled.id },
          })
        ).type,
        'ADJUSTMENT_OUT',
      );

      const purchase = await imports.create(
        {
          supplierId,
          orderDate: day(-4),
          items: [{ productId: a, quantity: '5', unitPrice: '10' }],
        },
        manager,
      );

      importIds.push(purchase.id);
      await imports.submit(purchase.id, {});
      await imports.approve(purchase.id, {});
      const purchaseDetail = await imports.get(purchase.id);
      const receipt = await receipts.create(
        {
          importOrderId: purchase.id,
          receivedDate: day(-1),
          items: [{ importOrderItemId: purchaseDetail.items[0]!.id, quantity: '3' }],
        },
        warehouseUser,
      );

      await receipts.post(receipt.id, warehouseUser);
      const dateQuery = { fromDate: day(-10), toDate: day(0) };

      assert.deepEqual(await reports.purchases({ ...dateQuery, supplierId, productId: a }), {
        totalOrders: 1,
        orderedAmount: '50.0000',
        receivedQuantity: '3.000',
      });
      const salesReport = await reports.sales({
        ...dateQuery,
        customerId,
        productId: a,
        groupBy: 'month',
      });

      assert.equal(salesReport.totalOrders, 2);
      assert.equal(
        salesReport.totalAmount,
        new Decimal(lineA.total_amount).plus(failedLine.total_amount).toFixed(4),
      );
      const inventoryReport = await reports.inventory({ categoryId });

      assert.equal(inventoryReport.totalProducts, 2);
      assert.equal(
        inventoryReport.items.find((item) => item.product.id === a)!.quantity,
        '102.000',
      );
      const dashboard = await reports.overview(dateQuery);

      assert.ok(dashboard.salesOrderCount >= 2);
      assert.ok(new Decimal(dashboard.outstandingReceivable).gte(order.total_amount));
      assert.equal(
        (await invoices.list({ ...new InvoicesQueryDto(), salesOrderId: order.id })).meta.total,
        5,
      );
      assert.ok(
        (await returns.list({ ...new SaleReturnsQueryDto(), salesOrderId: order.id })).meta.total >=
          2,
      );
      assert.ok(
        (await adjustments.list({ ...new StockAdjustmentsQueryDto(), keyword: adjustment.code }))
          .meta.total === 1,
      );
    } finally {
      // Delete only UUID-scoped fixtures owned by this test, preserving existing warehouse and business data.
      try {
        await prisma.approval_requests.deleteMany({ where: { requested_by: { in: users } } });
        await prisma.payment_allocations.deleteMany({
          where: { payments: { customer_id: customerId } },
        });
        await prisma.payments.deleteMany({ where: { customer_id: customerId } });
        await prisma.invoices.deleteMany({ where: { sales_order_id: { in: orderIds } } });
        await prisma.sale_returns.deleteMany({ where: { sales_order_id: { in: orderIds } } });
        await prisma.deliveries.deleteMany({ where: { sales_order_id: { in: orderIds } } });
        await prisma.stock_reservations.deleteMany({
          where: { sale_order_items: { product_id: { in: products } } },
        });
        await prisma.sales_orders.deleteMany({ where: { id: { in: orderIds } } });
        await prisma.stock_adjustments.deleteMany({ where: { created_by: { in: users } } });
        await prisma.product_receipts.deleteMany({ where: { import_order_id: { in: importIds } } });
        await prisma.import_orders.deleteMany({ where: { id: { in: importIds } } });
        await prisma.inventory_transactions.deleteMany({ where: { product_id: { in: products } } });
        await prisma.inventory.deleteMany({ where: { product_id: { in: products } } });
        await prisma.products.deleteMany({ where: { id: { in: products } } });
        await prisma.product_categories.deleteMany({ where: { id: categoryId } });
        await prisma.customer_contacts.deleteMany({ where: { id: contactId } });
        await prisma.customer_addresses.deleteMany({ where: { id: addressId } });
        await prisma.customers.deleteMany({ where: { id: customerId } });
        await prisma.suppliers.deleteMany({ where: { id: supplierId } });
        await prisma.users.deleteMany({ where: { id: { in: users } } });

        if (ownedWarehouseId) {
          await prisma.warehouses.delete({ where: { id: ownedWarehouseId } });
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  },
);
