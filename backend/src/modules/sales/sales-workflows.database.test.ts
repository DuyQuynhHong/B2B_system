import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../../../generated/prisma/client.js';
import { businessDate } from '../../common/request-validation.js';
import { PrismaService } from '../../database/prisma.service.js';
import { PrismaWriteService } from '../../database/prisma-write.service.js';
import { PasswordService } from '../identity/auth/password.service.js';
import { PricingResolveService } from '../pricing/resolve/pricing-resolve.service.js';
import { WarehouseService } from '../inventory/warehouse/warehouse.service.js';
import { OrderStockService } from '../inventory/stock-reservations/order-stock.service.js';
import { StockReservationsService } from '../inventory/stock-reservations/stock-reservations.service.js';
import { ReservationsQueryDto } from '../inventory/stock-reservations/stock-reservation.dto.js';
import { ProductReceiptsService } from '../procurement/product-receipts/product-receipts.service.js';
import { DeliveriesService } from '../fulfillment/deliveries/deliveries.service.js';
import { DeliveriesQueryDto } from '../fulfillment/deliveries/delivery.dto.js';
import { SaleRequestsService } from './sale-requests/sale-requests.service.js';
import { SalesPricingService } from './shared/sales-pricing.service.js';
import { QuotationsService } from './quotations/quotations.service.js';
import { QuotationsQueryDto } from './quotations/quotation.dto.js';
import { SalesOrdersService } from './sales-orders/sales-orders.service.js';
import { SalesOrdersQueryDto } from './sales-orders/sales-order.dto.js';

const status = (expected: number) => (error: unknown) =>
  error instanceof HttpException && error.getStatus() === expected;

test(
  'PostgreSQL: quotation snapshots, partial/full reservations, delivery batches, payments, races and rollback',
  {
    skip: process.env.RUN_DATABASE_TESTS !== '1',
    timeout: 180000,
  },
  async () => {
    const prisma = new PrismaService(new ConfigService({ DATABASE_URL: process.env.DATABASE_URL }));
    const tag = 'FLOW-' + randomUUID().slice(0, 8);
    const categoryId = randomUUID();
    const customerId = randomUUID();
    const otherCustomerId = randomUUID();
    const addressId = randomUUID();
    const contactId = randomUUID();
    const priceListId = randomUUID();
    const groupId = randomUUID();
    const policyId = randomUUID();
    const supplierId = randomUUID();
    const products = [randomUUID(), randomUUID(), randomUUID()];
    const [a, b, c] = products as [string, string, string];
    const users = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const [sales, warehouseUser, deliveryUser, accountant, purchasing] = users as [
      string,
      string,
      string,
      string,
      string,
    ];
    const orders: string[] = [];
    const quotes: string[] = [];
    const requests: string[] = [];
    const imports: string[] = [];
    let ownedWarehouseId: string | undefined;
    const day = (offset: number) =>
      new Date(businessDate().getTime() + offset * 86400000).toISOString().slice(0, 10);

    await prisma.$connect();

    try {
      if (!(await prisma.warehouses.count())) {
        ownedWarehouseId = randomUUID();
        await prisma.warehouses.create({
          data: { id: ownedWarehouseId, code: tag, name: tag, address: 'Isolated test fixture' },
        });
      }

      const warehouses = new WarehouseService(prisma);
      const writes = new PrismaWriteService(prisma);
      const stock = new OrderStockService(warehouses);
      const warehouse = await warehouses.getActive();
      const pricing = new SalesPricingService(new PricingResolveService(prisma));
      const quotations = new QuotationsService(prisma, writes, pricing);
      const salesOrders = new SalesOrdersService(prisma, writes, pricing, stock);
      const reservations = new StockReservationsService(prisma, writes, stock);
      const deliveries = new DeliveriesService(prisma, writes, stock, warehouses);
      const receipts = new ProductReceiptsService(prisma, warehouses);
      const saleRequests = new SaleRequestsService(prisma);
      const password = await new PasswordService().hash(randomUUID());
      const roles = ['SALES', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT', 'PURCHASING'] as const;

      await prisma.users.createMany({
        data: users.map((id, i) => ({
          id,
          username: tag + i,
          email: tag + i + '@example.test',
          full_name: tag,
          role: roles[i]!,
          password_hash: password,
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
      await prisma.customer_groups.create({ data: { id: groupId, name: tag } });
      await prisma.customers.createMany({
        data: [customerId, otherCustomerId].map((id, i) => ({
          id,
          code: tag + i,
          name: tag,
          customer_group_id: groupId,
        })),
      });
      // A fixture-specific policy keeps pricing deterministic even if demo/global policies change.
      await prisma.discount_policies.create({
        data: {
          id: policyId,
          name: tag,
          discount_type: 'PERCENTAGE',
          discount_value: '0',
          customer_group_id: groupId,
          start_date: new Date(day(-30)),
          status: 'ACTIVE',
        },
      });
      await prisma.customer_addresses.create({
        data: { id: addressId, customer_id: customerId, address: 'Isolated shipping address' },
      });
      await prisma.customer_contacts.create({
        data: { id: contactId, customer_id: customerId, name: tag },
      });
      await prisma.price_lists.create({
        data: {
          id: priceListId,
          name: tag,
          customer_id: customerId,
          start_date: new Date(day(-30)),
          status: 'ACTIVE',
          price_list_items: {
            create: products.map((product_id) => ({
              product_id,
              price: '100.1234',
              min_quantity: '1',
            })),
          },
        },
      });
      const stockWhere = (productId: string) => ({
        warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: productId },
      });

      for (const productId of products) {
        const quantity = productId === b ? '2' : '20';

        await prisma.inventory.create({
          data: { warehouse_id: warehouse.id, product_id: productId, quantity },
        });
        await prisma.inventory_transactions.create({
          data: {
            warehouse_id: warehouse.id,
            product_id: productId,
            quantity,
            type: 'RECEIPT',
            created_by: warehouseUser,
            reference_type: 'TEST_OPENING',
            reference_id: productId,
          },
        });
      }

      const quoteDto = {
        customerId,
        validFrom: day(-1),
        validUntil: day(5),
        items: [
          { productId: a, quantity: '10', discountPercent: '5', taxPercent: '8' },
          { productId: b, quantity: '4' },
        ],
      };
      const makeQuote = async (dto = quoteDto) => {
        const row = await quotations.create(dto, sales);

        quotes.push(row.id);

        return row;
      };
      const makeOrder = async (quantity = '3') => {
        const row = await salesOrders.create(
          {
            customerId,
            shippingAddressId: addressId,
            orderDate: day(-3),
            items: [{ productId: c, quantity, unitPrice: '10' }],
          },
          sales,
        );

        orders.push(row.id);

        return row;
      };
      const makeDelivery = (order: Awaited<ReturnType<typeof makeOrder>>, quantity: string) =>
        deliveries.create(order.id, {
          assignedTo: deliveryUser,
          items: [{ saleOrderItemId: order.items[0]!.id, quantity }],
        });
      const handover = { id: deliveryUser, role: 'DELIVERY' };

      const request = await saleRequests.create({
        requestedByContactId: contactId,
        requestedDate: day(-3),
        items: [
          { productId: a, quantity: '10' },
          { productId: b, quantity: '4' },
        ],
      });

      requests.push(request.id);
      await saleRequests.submit(request.id);
      const quote = await quotations.create({ ...quoteDto, saleRequestId: request.id }, sales);

      quotes.push(quote.id);
      assert.equal(
        (await quotations.update(quote.id, { note: 'Reviewed draft' })).note,
        'Reviewed draft',
      );
      await assert.rejects(quotations.update(quote.id, { validUntil: day(-2) }), status(400));
      await assert.rejects(
        quotations.create(
          { ...quoteDto, customerId: otherCustomerId, saleRequestId: request.id },
          sales,
        ),
        status(400),
      );
      await quotations.send(quote.id);
      assert.equal((await saleRequests.get(request.id)).status, 'QUOTED');
      await assert.rejects(
        saleRequests.cancel(request.id, { reason: 'Has quotation' }),
        status(409),
      );
      await prisma.price_list_items.updateMany({
        where: { price_list_id: priceListId, product_id: a },
        data: { price: '200' },
      });
      assert.equal(
        (await quotations.get(quote.id)).items.find((item) => item.productId === a)!.unitPrice,
        quote.items.find((item) => item.productId === a)!.unitPrice,
        'sent snapshots do not follow later price changes',
      );
      await quotations.accept(quote.id);
      await assert.rejects(
        quotations.update(quote.id, { note: 'Cannot edit snapshot' }),
        status(409),
      );
      const expired = await makeQuote({ ...quoteDto, validFrom: day(-5), validUntil: day(-2) });

      await assert.rejects(quotations.send(expired.id), status(409));
      await quotations.cancel(expired.id, 'Expired draft');
      const rejected = await makeQuote();

      await quotations.send(rejected.id);
      assert.equal(
        (await quotations.reject(rejected.id, 'Customer postponed')).rejectionReason,
        'Customer postponed',
      );
      const expiredAfterSend = await makeQuote();

      await quotations.send(expiredAfterSend.id);
      await prisma.quotations.update({
        where: { id: expiredAfterSend.id },
        data: { valid_from: new Date(day(-5)), valid_until: new Date(day(-1)) },
      });
      await assert.rejects(quotations.accept(expiredAfterSend.id), status(409));
      const editable = await makeQuote();
      const replaced = await quotations.update(editable.id, {
        items: [{ productId: b, quantity: '2.125', taxPercent: '8' }],
        note: null,
      });

      assert.equal(replaced.items.length, 1);
      assert.equal(replaced.items[0]!.productId, b);
      assert.equal(replaced.items[0]!.quantity, '2.125');
      assert.equal(replaced.note, null);
      await quotations.cancel(editable.id, 'Draft replacement tested');

      const order = await salesOrders.create(
        {
          customerId,
          quotationId: quote.id,
          shippingAddressId: addressId,
          orderDate: day(-1),
          items: [{ productId: c, quantity: '999', unitPrice: '0' }],
        },
        sales,
      );

      orders.push(order.id);
      assert.equal(order.requestId, request.id);
      assert.equal(order.totalAmount, quote.totalAmount);
      assert.equal(order.items.length, 2);
      assert.ok(order.items.every((item) => item.product.id !== c));
      assert.equal(
        (await salesOrders.update(order.id, { note: null })).totalAmount,
        quote.totalAmount,
      );
      await assert.rejects(salesOrders.update(order.id, { paymentDueDate: day(-2) }), status(400));
      assert.equal((await salesOrders.stockCheck(order.id)).canFullyReserve, false);
      await assert.rejects(salesOrders.confirm(order.id, 'FULL_ONLY', sales), status(409));
      assert.equal((await salesOrders.get(order.id)).status, 'DRAFT');
      assert.equal(
        await prisma.stock_reservations.count({
          where: { sale_order_items: { sales_order_id: order.id } },
        }),
        0,
      );
      const partial = await salesOrders.confirm(order.id, 'PARTIAL', sales);

      assert.equal(partial.shortages[0]!.shortageQuantity, '2.000');
      assert.equal(
        (await prisma.inventory.findUniqueOrThrow({ where: stockWhere(a) })).quantity.toString(),
        '20',
      );
      assert.equal((await salesOrders.allocate(order.id, sales)).reservations.length, 0);
      await assert.rejects(
        salesOrders.update(order.id, { note: 'Already confirmed' }),
        status(409),
      );
      await prisma.suppliers.create({ data: { id: supplierId, code: tag, name: tag } });
      const po = await prisma.import_orders.create({
        data: {
          code: tag,
          supplier_id: supplierId,
          created_by: purchasing,
          status: 'APPROVED',
          order_date: new Date(day(-3)),
          total_amount: '2',
          import_order_items: {
            create: { product_id: b, quantity: '2', unit_price: '1', total_amount: '2' },
          },
        },
        include: { import_order_items: true },
      });

      imports.push(po.id);
      const receipt = await receipts.create(
        {
          importOrderId: po.id,
          receivedDate: day(0),
          items: [{ importOrderItemId: po.import_order_items[0]!.id, quantity: '2' }],
        },
        warehouseUser,
      );

      await receipts.post(receipt.id, warehouseUser);
      assert.equal((await salesOrders.allocate(order.id, warehouseUser)).shortages.length, 0);
      assert.equal(
        (await salesOrders.allocate(order.id, warehouseUser)).reservations.length,
        0,
        'allocation is naturally repeat-safe',
      );

      const lineA = order.items.find((item) => item.product.id === a)!.id;
      const lineB = order.items.find((item) => item.product.id === b)!.id;
      const batch = (qa: string, qb: string) =>
        deliveries.create(order.id, {
          assignedTo: deliveryUser,
          items: [
            { saleOrderItemId: lineA, quantity: qa },
            { saleOrderItemId: lineB, quantity: qb },
          ],
        });
      const first = await batch('4', '1');
      const second = await batch('6', '3');

      assert.notEqual(first.batchNo, second.batchNo);
      await assert.rejects(batch('1', '1'), status(409));
      await assert.rejects(
        deliveries.create(order.id, { items: [{ saleOrderItemId: randomUUID(), quantity: '1' }] }),
        status(400),
      );
      assert.equal(
        (await deliveries.update(first.id, { note: 'First attempt' })).note,
        'First attempt',
      );
      await deliveries.cancel(first.id, 'Rescheduled first batch', warehouseUser);
      assert.equal(
        (await salesOrders.get(order.id)).items.find((item) => item.id === lineA)!.reservedQuantity,
        '6.000',
        'cancelling one batch keeps other batch reservations',
      );
      const activeA = await prisma.stock_reservations.findFirstOrThrow({
        where: { sale_order_item_id: lineA, status: 'ACTIVE' },
      });

      await assert.rejects(
        reservations.release(activeA.id, 'Still needed by another batch', sales),
        status(409),
      );
      await salesOrders.allocate(order.id, sales);
      const third = await batch('4', '1');

      await assert.rejects(deliveries.ship(second.id, warehouseUser), status(409));
      await deliveries.prepare(second.id);
      await assert.rejects(deliveries.update(second.id, { note: 'Too late' }), status(409));
      const shipped = await deliveries.ship(second.id, warehouseUser);

      assert.equal(shipped.delivery.status, 'SHIPPED');
      assert.equal(shipped.inventoryChanges.length, 2);
      assert.equal(
        (await salesOrders.get(order.id)).status,
        'PROCESSING',
        'stock-out does not mean successful handover',
      );
      await assert.rejects(deliveries.cancel(second.id, 'Already shipped', sales), status(409));
      await assert.rejects(
        deliveries.deliver(second.id, { receivedBy: 'Buyer' }, { id: sales, role: 'DELIVERY' }),
        status(403),
      );
      await deliveries.deliver(second.id, { receivedBy: 'Buyer' }, handover);
      assert.equal((await salesOrders.get(order.id)).status, 'PARTIALLY_DELIVERED');
      await deliveries.prepare(third.id);
      const shipRace = await Promise.allSettled([
        deliveries.ship(third.id, warehouseUser),
        deliveries.ship(third.id, warehouseUser),
      ]);

      assert.equal(shipRace.filter((row) => row.status === 'fulfilled').length, 1);
      assert.ok(
        status(409)(
          (shipRace.find((row) => row.status === 'rejected') as PromiseRejectedResult).reason,
        ),
      );
      await deliveries.deliver(third.id, { receivedBy: 'Buyer' }, handover);
      assert.equal((await salesOrders.get(order.id)).status, 'DELIVERED');
      assert.equal(
        (await prisma.inventory.findUniqueOrThrow({ where: stockWhere(a) })).quantity.toString(),
        '10',
      );
      assert.equal(
        (await prisma.inventory.findUniqueOrThrow({ where: stockWhere(b) })).quantity.toString(),
        '0',
      );
      assert.equal((await salesOrders.paymentSummary(order.id)).invoicedAmount, '0.0000');
      assert.equal((await salesOrders.paymentSummary(order.id)).unbilledAmount, quote.totalAmount);
      await assert.rejects(salesOrders.complete(order.id), status(409));

      const failedOrder = await makeOrder('5');

      await salesOrders.confirm(failedOrder.id, 'FULL_ONLY', sales);
      const failedDelivery = await makeDelivery(failedOrder, '2');

      await deliveries.prepare(failedDelivery.id);
      await deliveries.ship(failedDelivery.id, warehouseUser);
      const beforeFail = await prisma.inventory.findUniqueOrThrow({ where: stockWhere(c) });

      assert.equal(
        (await deliveries.fail(failedDelivery.id, 'Buyer unavailable', handover)).failureReason,
        'Buyer unavailable',
      );
      assert.equal(
        (await prisma.inventory.findUniqueOrThrow({ where: stockWhere(c) })).quantity.toString(),
        beforeFail.quantity.toString(),
      );
      await assert.rejects(
        deliveries.cancel(failedDelivery.id, 'Cannot silently restore shipped stock', sales),
        status(409),
      );
      await assert.rejects(
        salesOrders.cancel(failedOrder.id, 'Cannot cancel shipped order', sales),
        status(409),
      );
      await assert.rejects(makeDelivery(failedOrder, '4'), status(409));
      const holdOrder = await makeOrder('15');

      await salesOrders.confirm(holdOrder.id, 'FULL_ONLY', sales);
      const unreservedOrder = await makeOrder('1');

      assert.equal(
        (await salesOrders.confirm(unreservedOrder.id, 'PARTIAL', sales)).reservations.length,
        0,
      );
      const unreservedBatch = await makeDelivery(unreservedOrder, '1');

      await deliveries.prepare(unreservedBatch.id);
      await assert.rejects(
        deliveries.ship(unreservedBatch.id, warehouseUser),
        (error) =>
          status(409)(error) &&
          (error as HttpException).getResponse() instanceof Object &&
          ((error as HttpException).getResponse() as { code: string }).code ===
            'DELIVERY_NOT_RESERVED',
      );
      await deliveries.cancel(unreservedBatch.id, 'No reserved stock', warehouseUser);
      await salesOrders.cancel(unreservedOrder.id, 'No stock', sales);
      await salesOrders.cancel(holdOrder.id, 'Hold fixture done', sales);

      const releaseOrder = await makeOrder();
      const releasePlan = await salesOrders.confirm(releaseOrder.id, 'FULL_ONLY', sales);
      const released = await reservations.release(
        releasePlan.reservations[0]!.id,
        'Customer postponed',
        sales,
      );

      assert.equal(released.status, 'RELEASED');
      assert.equal(released.releaseReason, 'Customer postponed');
      await assert.rejects(reservations.release(released.id, 'Repeated', sales), status(409));
      assert.equal((await reservations.get(released.id)).status, 'RELEASED');
      await salesOrders.allocate(releaseOrder.id, sales);
      assert.equal(
        (await salesOrders.cancel(releaseOrder.id, 'Cancelled', sales)).releasedReservations.length,
        1,
      );
      const editedOrder = await makeOrder();
      const changedOrder = await salesOrders.update(editedOrder.id, {
        items: [{ productId: c, quantity: '2.125', unitPrice: '12.9876', taxPercent: '8' }],
        note: null,
      });

      assert.equal(changedOrder.items[0]!.quantity, '2.125');
      assert.equal(changedOrder.items[0]!.unitPrice, '12.9876');
      assert.notEqual(changedOrder.items[0]!.id, editedOrder.items[0]!.id);
      await salesOrders.cancel(editedOrder.id, 'Draft update checked', sales);

      const paymentOrder = await makeOrder('1');

      await salesOrders.confirm(paymentOrder.id, 'FULL_ONLY', sales);
      const paidDelivery = await makeDelivery(paymentOrder, '1');

      await deliveries.prepare(paidDelivery.id);
      await deliveries.ship(paidDelivery.id, warehouseUser);
      await deliveries.deliver(paidDelivery.id, { receivedBy: 'Buyer' }, handover);
      const invoiceData = {
        delivery_id: paidDelivery.id,
        sales_order_id: paymentOrder.id,
        customer_id: customerId,
        invoice_date: new Date(day(-1)),
        due_date: new Date(day(-1)),
        subtotal: '10',
        total_amount: '10',
      };
      const draft = await prisma.invoices.create({ data: { ...invoiceData, code: tag + '-D' } });

      assert.equal((await salesOrders.paymentSummary(paymentOrder.id)).invoicedAmount, '0.0000');
      await prisma.invoices.update({
        where: { id: draft.id },
        data: { status: 'VOID', void_reason: 'Reissued' },
      });
      const issued = await prisma.invoices.create({
        data: {
          ...invoiceData,
          code: tag + '-I',
          status: 'ISSUED',
          invoice_items: {
            create: {
              delivery_item_id: paidDelivery.items[0]!.id,
              product_id: c,
              quantity: '1',
              unit_price: '10',
              total_amount: '10',
            },
          },
        },
      });

      assert.equal((await salesOrders.paymentSummary(paymentOrder.id)).paymentStatus, 'OVERDUE');
      const payment = await prisma.payments.create({
        data: {
          code: tag,
          customer_id: customerId,
          created_by: accountant,
          amount: '4',
          payment_date: new Date(),
          method: 'BANK_TRANSFER',
          status: 'COMPLETED',
          payment_allocations: { create: { invoice_id: issued.id, amount: '4' } },
        },
      });

      assert.ok(payment.id);
      await prisma.invoices.update({
        where: { id: issued.id },
        data: { paid_amount: '4', status: 'PARTIALLY_PAID' },
      });
      const partialPayment = await salesOrders.paymentSummary(paymentOrder.id);

      assert.equal(partialPayment.paidAmount, '4.0000');
      assert.equal(partialPayment.invoiceOutstandingAmount, '6.0000');
      assert.equal(partialPayment.paymentStatus, 'OVERDUE');
      await assert.rejects(salesOrders.complete(paymentOrder.id), status(409));
      await prisma.payments.update({
        where: { id: payment.id },
        data: {
          amount: '10',
          payment_allocations: {
            updateMany: { where: { invoice_id: issued.id }, data: { amount: '10' } },
          },
        },
      });
      await prisma.invoices.update({
        where: { id: issued.id },
        data: { paid_amount: '10', status: 'PAID' },
      });
      const summary = await salesOrders.paymentSummary(paymentOrder.id);

      assert.equal(summary.invoicedAmount, '10.0000');
      assert.equal(summary.paidAmount, '10.0000');
      assert.equal(summary.invoiceOutstandingAmount, '0.0000');
      assert.equal(summary.unbilledAmount, '0.0000');
      assert.equal((await salesOrders.complete(paymentOrder.id)).status, 'COMPLETED');
      await assert.rejects(salesOrders.complete(paymentOrder.id), status(409));

      const raceOrders = [await makeOrder('12'), await makeOrder('12')];
      const race = await Promise.allSettled(
        raceOrders.map((row) => salesOrders.confirm(row.id, 'FULL_ONLY', sales)),
      );

      assert.equal(race.filter((row) => row.status === 'fulfilled').length, 1);
      assert.ok(
        status(409)(
          (race.find((row) => row.status === 'rejected') as PromiseRejectedResult).reason,
        ),
      );

      for (const row of raceOrders) {
        await salesOrders.cancel(row.id, 'Race fixture done', sales);
      }

      const rollback = await makeOrder('1');
      const beforeRollback = await prisma.inventory.findUniqueOrThrow({ where: stockWhere(c) });

      await assert.rejects(
        salesOrders.confirm(rollback.id, 'FULL_ONLY', randomUUID()),
        status(409),
      );
      assert.equal((await salesOrders.get(rollback.id)).status, 'DRAFT');
      assert.equal(
        (
          await prisma.inventory.findUniqueOrThrow({ where: stockWhere(c) })
        ).reserved_quantity.toString(),
        beforeRollback.reserved_quantity.toString(),
      );
      await salesOrders.confirm(rollback.id, 'FULL_ONLY', sales);
      const rollbackDelivery = await makeDelivery(rollback, '1');

      await deliveries.prepare(rollbackDelivery.id);
      await assert.rejects(deliveries.ship(rollbackDelivery.id, randomUUID()), status(409));
      assert.equal((await deliveries.get(rollbackDelivery.id)).status, 'PREPARING');
      assert.equal((await salesOrders.get(rollback.id)).items[0]!.deliveredQuantity, '0.000');
      assert.equal((await salesOrders.get(rollback.id)).items[0]!.reservedQuantity, '1.000');
      assert.equal(
        await prisma.inventory_transactions.count({ where: { reference_id: rollbackDelivery.id } }),
        0,
      );

      assert.equal(
        (await quotations.list({ ...new QuotationsQueryDto(), customerId })).meta.total,
        quotes.length,
      );
      assert.equal(
        (await salesOrders.list({ ...new SalesOrdersQueryDto(), customerId })).meta.total,
        orders.length,
      );
      assert.equal(
        (await deliveries.list({ ...new DeliveriesQueryDto(), salesOrderId: order.id })).meta.total,
        3,
      );
      assert.ok(
        (await reservations.list({ ...new ReservationsQueryDto(), salesOrderId: order.id })).meta
          .total > 0,
      );

      for (const productId of products) {
        const inventory = await prisma.inventory.findUniqueOrThrow({
          where: stockWhere(productId),
        });
        const ledger = await prisma.inventory_transactions.findMany({
          where: { product_id: productId },
        });
        const sum = (type: string) =>
          ledger
            .filter((row) => row.type === type)
            .reduce((total, row) => total.plus(row.quantity), new Prisma.Decimal(0));

        assert.ok(inventory.quantity.eq(sum('RECEIPT').minus(sum('DELIVERY'))));
        assert.ok(inventory.reserved_quantity.eq(sum('RESERVATION').minus(sum('RELEASE'))));
        const active = await prisma.stock_reservations.aggregate({
          where: { status: 'ACTIVE', sale_order_items: { product_id: productId } },
          _sum: { quantity: true },
        });

        assert.ok(inventory.reserved_quantity.eq(active._sum.quantity ?? 0));
      }
    } finally {
      try {
        await prisma.payments.deleteMany({
          where: { customer_id: { in: [customerId, otherCustomerId] } },
        });
        await prisma.invoices.deleteMany({ where: { sales_order_id: { in: orders } } });
        await prisma.deliveries.deleteMany({ where: { sales_order_id: { in: orders } } });
        await prisma.stock_reservations.deleteMany({
          where: { sale_order_items: { sales_order_id: { in: orders } } },
        });
        await prisma.sales_orders.deleteMany({ where: { id: { in: orders } } });
        await prisma.quotations.deleteMany({ where: { id: { in: quotes } } });
        await prisma.sale_requests.deleteMany({ where: { id: { in: requests } } });
        await prisma.product_receipts.deleteMany({ where: { import_order_id: { in: imports } } });
        await prisma.import_orders.deleteMany({ where: { id: { in: imports } } });
        await prisma.suppliers.deleteMany({ where: { id: supplierId } });
        await prisma.price_lists.deleteMany({ where: { id: priceListId } });
        await prisma.discount_policies.deleteMany({ where: { id: policyId } });
        await prisma.customer_contacts.deleteMany({ where: { id: contactId } });
        await prisma.customer_addresses.deleteMany({ where: { id: addressId } });
        await prisma.customers.deleteMany({ where: { id: { in: [customerId, otherCustomerId] } } });
        await prisma.customer_groups.deleteMany({ where: { id: groupId } });
        await prisma.inventory_transactions.deleteMany({ where: { product_id: { in: products } } });
        await prisma.inventory.deleteMany({ where: { product_id: { in: products } } });
        await prisma.products.deleteMany({ where: { id: { in: products } } });
        await prisma.product_categories.deleteMany({ where: { id: categoryId } });
        await prisma.users.deleteMany({ where: { id: { in: users } } });

        if (ownedWarehouseId) {
          await prisma.warehouses.deleteMany({ where: { id: ownedWarehouseId } });
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  },
);
