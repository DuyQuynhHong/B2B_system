import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service.js';
import { PasswordService } from '../identity/auth/password.service.js';
import { ImportOrdersService } from '../procurement/import-orders/import-orders.service.js';
import { ProductReceiptsService } from '../procurement/product-receipts/product-receipts.service.js';
import { SaleRequestsService } from '../sales/sale-requests/sale-requests.service.js';
import { WarehouseService } from './warehouse/warehouse.service.js';
import { InventoryService } from './stock/inventory.service.js';
import { InventoryQueryDto, InventoryTransactionsQueryDto } from './stock/inventory.dto.js';
import { ProductReceiptsQueryDto } from '../procurement/product-receipts/product-receipt.dto.js';
import { SaleRequestsQueryDto } from '../sales/sale-requests/sale-request.dto.js';

const status = (expected: number) => (error: unknown) =>
  error instanceof HttpException && error.getStatus() === expected;

test(
  'PostgreSQL: receipts post atomically, competing receipts cannot over-receive, requests obey their lifecycle',
  {
    skip: process.env.RUN_DATABASE_TESTS !== '1',
    timeout: 180000,
  },
  async () => {
    const prisma = new PrismaService(new ConfigService({ DATABASE_URL: process.env.DATABASE_URL }));
    const tag = 'IT-' + randomUUID().slice(0, 8);
    const categoryId = randomUUID();
    const supplierId = randomUUID();
    const customerId = randomUUID();
    const contactId = randomUUID();
    const productIds = [randomUUID(), randomUUID(), randomUUID()];
    const userIds = [randomUUID(), randomUUID()];
    const orderIds: string[] = [];
    const requestIds: string[] = [];
    const quoteIds: string[] = [];
    let ownedWarehouseId: string | undefined;
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

    await prisma.$connect();

    try {
      if (!(await prisma.warehouses.count())) {
        ownedWarehouseId = randomUUID();
        await prisma.warehouses.create({
          data: { id: ownedWarehouseId, code: tag, name: tag, address: 'Isolated test fixture' },
        });
      }

      const warehouses = new WarehouseService(prisma);
      const warehouse = await warehouses.getActive();
      const inventory = new InventoryService(prisma, warehouses);
      const receipts = new ProductReceiptsService(prisma, warehouses);
      const requests = new SaleRequestsService(prisma);
      const imports = new ImportOrdersService(prisma);
      const hash = await new PasswordService().hash(randomUUID());

      await prisma.users.createMany({
        data: userIds.map((id, index) => ({
          id,
          username: tag + index,
          email: tag + index + '@example.test',
          full_name: tag,
          password_hash: hash,
          role: index ? ('WAREHOUSE' as const) : ('PURCHASING' as const),
        })),
      });
      await prisma.product_categories.create({ data: { id: categoryId, name: tag } });
      await prisma.products.createMany({
        data: productIds.map((id, index) => ({
          id,
          code: tag + '-' + index,
          name: tag + '-' + index,
          category_id: categoryId,
          unit: 'pcs',
          base_price: '100',
        })),
      });
      await prisma.suppliers.create({ data: { id: supplierId, code: tag, name: tag } });
      await prisma.customers.create({ data: { id: customerId, code: tag, name: tag } });
      await prisma.customer_contacts.create({
        data: { id: contactId, customer_id: customerId, name: tag, is_primary: true },
      });
      const makeOrder = async (products: Array<{ id: string; quantity: string }>) => {
        const order = await imports.create(
          {
            supplierId,
            orderDate: day(-3),
            items: products.map((row) => ({
              productId: row.id,
              quantity: row.quantity,
              unitPrice: '70.1234',
            })),
          },
          userIds[0]!,
        );

        orderIds.push(order.id);
        await imports.submit(order.id, {});
        await imports.approve(order.id, {});

        return imports.get(order.id);
      };
      const stockWhere = (productId: string) => ({
        warehouse_id_product_id: { warehouse_id: warehouse.id, product_id: productId },
      });
      const zero = await inventory.get(productIds[0]!);

      assert.equal(zero.quantity, '0.000');
      assert.equal(zero.availableQuantity, '0.000');
      assert.equal(
        (await inventory.list({ ...new InventoryQueryDto(), keyword: tag, lowStock: true })).meta
          .total,
        3,
      );
      const order = await makeOrder([
        { id: productIds[0]!, quantity: '10' },
        { id: productIds[1]!, quantity: '8' },
      ]);
      const firstLine = order.items.find((item) => item.product.id === productIds[0])!;
      const secondLine = order.items.find((item) => item.product.id === productIds[1])!;
      const receipt = await receipts.create(
        {
          importOrderId: order.id,
          receivedDate: day(-1),
          note: 'Keep note',
          items: [
            { importOrderItemId: firstLine.id, quantity: '4' },
            { importOrderItemId: secondLine.id, quantity: '3' },
          ],
        },
        userIds[1]!,
      );

      assert.equal(
        (await inventory.get(productIds[0]!)).quantity,
        '0.000',
        'draft does not add stock',
      );
      assert.equal((await receipts.update(receipt.id, { note: null })).note, null);
      await assert.rejects(receipts.update(receipt.id, { receivedDate: day(-4) }), status(400));
      const posted = await receipts.post(receipt.id, userIds[1]!);

      assert.equal(posted.receipt.status, 'POSTED');
      assert.equal(posted.importOrderStatus, 'PARTIALLY_RECEIVED');
      assert.equal(
        posted.inventoryChanges.find((row) => row.productId === productIds[0])!.delta,
        '4.000',
      );
      await assert.rejects(receipts.post(receipt.id, userIds[1]!), status(409));
      assert.equal(
        await prisma.inventory_transactions.count({ where: { reference_id: receipt.id } }),
        2,
      );
      await assert.rejects(
        receipts.create(
          {
            importOrderId: order.id,
            receivedDate: day(-1),
            items: [{ importOrderItemId: firstLine.id, quantity: '7' }],
          },
          userIds[1]!,
        ),
        status(409),
      );
      await assert.rejects(
        receipts.create(
          {
            importOrderId: order.id,
            receivedDate: day(-1),
            items: [{ importOrderItemId: randomUUID(), quantity: '1' }],
          },
          userIds[1]!,
        ),
        status(400),
      );
      const cancelled = await receipts.create(
        {
          importOrderId: order.id,
          receivedDate: day(-1),
          items: [{ importOrderItemId: firstLine.id, quantity: '1' }],
        },
        userIds[1]!,
      );

      await receipts.cancel(cancelled.id, { reason: 'Not needed' });
      assert.equal((await inventory.get(productIds[0]!)).quantity, '4.000');
      const last = await receipts.create(
        {
          importOrderId: order.id,
          receivedDate: day(-1),
          items: [
            { importOrderItemId: firstLine.id, quantity: '6' },
            { importOrderItemId: secondLine.id, quantity: '5' },
          ],
        },
        userIds[1]!,
      );

      assert.equal((await receipts.post(last.id, userIds[1]!)).importOrderStatus, 'RECEIVED');
      await assert.rejects(
        receipts.cancel(last.id, { reason: 'Cannot reverse posted stock' }),
        status(409),
      );
      const availability = await inventory.checkAvailability({
        items: [{ productId: productIds[0]!, quantity: '12.125' }],
      });

      assert.equal(availability[0]!.availableQuantity, '10.000');
      assert.equal(availability[0]!.shortageQuantity, '2.125');
      assert.equal(availability[0]!.sufficient, false);
      assert.equal(
        (await inventory.get(productIds[0]!)).reservedQuantity,
        '0.000',
        'availability checks do not reserve',
      );
      assert.equal(
        (await inventory.list({ ...new InventoryQueryDto(), keyword: tag, lowStock: true })).meta
          .total,
        1,
      );
      await prisma.inventory.update({
        where: stockWhere(productIds[1]!),
        data: { reserved_quantity: '8' },
      });
      assert.equal(
        (await inventory.list({ ...new InventoryQueryDto(), keyword: tag, lowStock: true })).meta
          .total,
        2,
        'fully reserved stock is also unavailable',
      );
      assert.equal(
        (
          await inventory.checkAvailability({
            items: [{ productId: productIds[1]!, quantity: '0.125' }],
          })
        )[0]!.shortageQuantity,
        '0.125',
      );
      await prisma.inventory.update({
        where: stockWhere(productIds[1]!),
        data: { reserved_quantity: '0' },
      });
      assert.ok(
        (await receipts.list({ ...new ProductReceiptsQueryDto(), importOrderId: order.id })).meta
          .total >= 3,
      );
      assert.equal(
        (
          await inventory.transactions({
            ...new InventoryTransactionsQueryDto(),
            referenceId: receipt.id,
          })
        ).meta.total,
        2,
      );

      // Distinct drafts may each fit now, but only one may consume the same remaining capacity.
      const raceOrder = await makeOrder([{ id: productIds[0]!, quantity: '10' }]);
      const raceDrafts = [];

      for (let i = 0; i < 2; i++) {
        raceDrafts.push(
          await receipts.create(
            {
              importOrderId: raceOrder.id,
              receivedDate: day(-1),
              items: [{ importOrderItemId: raceOrder.items[0]!.id, quantity: '7' }],
            },
            userIds[1]!,
          ),
        );
      }

      const race = await Promise.allSettled(
        raceDrafts.map((row) => receipts.post(row.id, userIds[1]!)),
      );

      assert.equal(race.filter((row) => row.status === 'fulfilled').length, 1);
      const rejected = race.find((row) => row.status === 'rejected') as PromiseRejectedResult;

      assert.ok(
        status(409)(rejected.reason),
        JSON.stringify({ code: rejected.reason?.code, meta: rejected.reason?.meta }),
      );
      assert.equal(
        (
          await prisma.import_order_items.findUniqueOrThrow({
            where: { id: raceOrder.items[0]!.id },
          })
        ).received_quantity.toString(),
        '7',
      );
      assert.equal((await inventory.get(productIds[0]!)).quantity, '17.000');

      // Force an FK failure after stock and PO line changes; every intermediate write must roll back.
      const rollbackOrder = await makeOrder([{ id: productIds[2]!, quantity: '5' }]);
      const rollbackReceipt = await receipts.create(
        {
          importOrderId: rollbackOrder.id,
          receivedDate: day(-1),
          items: [{ importOrderItemId: rollbackOrder.items[0]!.id, quantity: '5' }],
        },
        userIds[1]!,
      );

      await assert.rejects(receipts.post(rollbackReceipt.id, randomUUID()), status(409));
      assert.equal(await prisma.inventory.findUnique({ where: stockWhere(productIds[2]!) }), null);
      assert.equal((await receipts.get(rollbackReceipt.id)).status, 'DRAFT');
      assert.equal(
        (
          await prisma.import_order_items.findUniqueOrThrow({
            where: { id: rollbackOrder.items[0]!.id },
          })
        ).received_quantity.toString(),
        '0',
      );
      assert.equal(
        await prisma.inventory_transactions.count({ where: { reference_id: rollbackReceipt.id } }),
        0,
      );
      await prisma.inventory.create({
        data: {
          warehouse_id: warehouse.id,
          product_id: productIds[2]!,
          quantity: '999999999999999.999',
        },
      });
      await assert.rejects(receipts.post(rollbackReceipt.id, userIds[1]!), status(400));
      assert.equal((await receipts.get(rollbackReceipt.id)).status, 'DRAFT');
      await prisma.inventory.delete({ where: stockWhere(productIds[2]!) });
      const future = await receipts.create(
        {
          importOrderId: rollbackOrder.id,
          receivedDate: day(1),
          items: [{ importOrderItemId: rollbackOrder.items[0]!.id, quantity: '1' }],
        },
        userIds[1]!,
      );

      await assert.rejects(receipts.post(future.id, userIds[1]!), status(400));
      await receipts.cancel(future.id, { reason: 'Rescheduled' });
      const moveOrder = await makeOrder([{ id: productIds[1]!, quantity: '2' }]);

      await assert.rejects(
        receipts.update(rollbackReceipt.id, { importOrderId: moveOrder.id }),
        status(400),
      );
      await assert.rejects(
        receipts.update(rollbackReceipt.id, {
          importOrderId: moveOrder.id,
          items: [{ importOrderItemId: rollbackOrder.items[0]!.id, quantity: '1' }],
        }),
        status(400),
      );
      const moved = await receipts.update(rollbackReceipt.id, {
        importOrderId: moveOrder.id,
        items: [
          { importOrderItemId: moveOrder.items[0]!.id, quantity: '2', note: 'Replacement line' },
        ],
      });

      assert.equal(moved.code, rollbackReceipt.code);
      assert.equal(moved.importOrderId, moveOrder.id);
      assert.equal(moved.items.length, 1);
      assert.equal((await receipts.post(moved.id, userIds[1]!)).importOrderStatus, 'RECEIVED');
      assert.equal((await inventory.get(productIds[1]!)).quantity, '10.000');

      const makeRequest = async () => {
        const row = await requests.create({
          requestedByContactId: contactId,
          requestedDate: day(-1),
          note: 'Original',
          items: [{ productId: productIds[0]!, quantity: '2' }],
        });

        requestIds.push(row.id);

        return row;
      };
      const sale = await makeRequest();

      assert.equal(sale.customer.id, customerId);
      assert.equal(sale.requestedByContact.customerId, customerId);
      const changed = await requests.update(sale.id, {
        note: null,
        items: [{ productId: productIds[1]!, quantity: '3.125' }],
      });

      assert.equal(changed.items.length, 1);
      assert.equal(changed.items[0]!.quantity, '3.125');
      assert.equal(changed.note, null);
      assert.equal((await requests.submit(sale.id)).status, 'SUBMITTED');
      assert.equal((await requests.approve(sale.id, { note: 'Reviewed' })).status, 'APPROVED');
      await assert.rejects(requests.approve(sale.id, {}), status(409));
      await assert.rejects(requests.update(sale.id, { note: 'Not draft' }), status(409));
      const quoteId = randomUUID();

      quoteIds.push(quoteId);
      await prisma.quotations.create({
        data: {
          id: quoteId,
          code: tag,
          created_by: userIds[0]!,
          status: 'SENT',
          valid_from: new Date(day(-1)),
          valid_until: new Date(day(10)),
          customer_id: customerId,
          sale_request_id: sale.id,
          subtotal: '0',
          total_amount: '0',
        },
      });
      await assert.rejects(requests.cancel(sale.id, { reason: 'Has quotation' }), status(409));
      const reject = await makeRequest();

      await requests.submit(reject.id);
      assert.equal(
        (await requests.reject(reject.id, { reason: 'Customer postponed' })).status,
        'REJECTED',
      );
      await assert.rejects(requests.submit(reject.id), status(409));
      const cancel = await makeRequest();

      assert.equal(
        (await requests.cancel(cancel.id, { reason: 'Duplicate request' })).status,
        'CANCELLED',
      );
      const unavailable = await makeRequest();

      await prisma.customer_contacts.update({
        where: { id: contactId },
        data: { deleted_at: new Date() },
      });
      await assert.rejects(requests.submit(unavailable.id), status(404));
      await prisma.customer_contacts.update({
        where: { id: contactId },
        data: { deleted_at: null },
      });
      await prisma.customers.update({ where: { id: customerId }, data: { status: 'INACTIVE' } });
      await assert.rejects(requests.submit(unavailable.id), status(409));
      await prisma.customers.update({ where: { id: customerId }, data: { status: 'ACTIVE' } });
      assert.equal(
        (await requests.list({ ...new SaleRequestsQueryDto(), customerId })).meta.total,
        requestIds.length,
      );
      assert.equal(
        (await inventory.get(productIds[0]!)).quantity,
        '17.000',
        'request workflow never changes stock',
      );
    } finally {
      try {
        await prisma.inventory_transactions.deleteMany({
          where: { product_id: { in: productIds } },
        });
        await prisma.inventory.deleteMany({ where: { product_id: { in: productIds } } });
        await prisma.product_receipts.deleteMany({ where: { import_order_id: { in: orderIds } } });
        await prisma.import_orders.deleteMany({ where: { id: { in: orderIds } } });
        await prisma.quotations.deleteMany({ where: { id: { in: quoteIds } } });
        await prisma.sale_requests.deleteMany({ where: { id: { in: requestIds } } });
        await prisma.customer_contacts.deleteMany({ where: { id: contactId } });
        await prisma.customers.deleteMany({ where: { id: customerId } });
        await prisma.suppliers.deleteMany({ where: { id: supplierId } });
        await prisma.products.deleteMany({ where: { id: { in: productIds } } });
        await prisma.product_categories.deleteMany({ where: { id: categoryId } });
        await prisma.users.deleteMany({ where: { id: { in: userIds } } });

        if (ownedWarehouseId) {
          await prisma.warehouses.deleteMany({ where: { id: ownedWarehouseId } });
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  },
);
