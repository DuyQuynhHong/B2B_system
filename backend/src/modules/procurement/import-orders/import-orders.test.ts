import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { HttpException, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  Prisma,
  type import_orders,
  type import_order_items,
  type suppliers,
} from '../../../../generated/prisma/client.js';
import { entity_status, user_role } from '../../../../generated/prisma/enums.js';
import { ApiExceptionFilter } from '../../../common/api-exception.filter.js';
import { ApiResponseInterceptor } from '../../../common/api-response.interceptor.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { IdentityModule } from '../../identity/identity.module.js';
import { TokenService } from '../../identity/auth/token.service.js';
import { ProcurementModule } from '../procurement.module.js';
import { ImportOrdersService } from './import-orders.service.js';
import { calculateImportOrder } from './import-order-calculation.js';
import type { CreateImportOrderDto } from './dto/create-import-order.dto.js';
import type { ImportOrderDetail } from './import-order.mapper.js';

const supplierId = '11111111-1111-4111-8111-111111111111';
const productId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherProductId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const userId = '33333333-3333-4333-8333-333333333333';
const orderId = '44444444-4444-4444-8444-444444444444';
const valid: CreateImportOrderDto = {
  supplierId,
  orderDate: '2026-10-26',
  expectedDate: '2026-10-30',
  note: 'Original note',
  items: [{ productId, quantity: '1.125', unitPrice: '10.1234' }],
};
const hasCode = (status: number, code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === status &&
  (error.getResponse() as { code: string }).code === code;
const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('Database error', { code, clientVersion: '7.9.1' });

type LineInput = ReturnType<typeof calculateImportOrder>['lines'][number];
type WriteData = Partial<import_orders> & {
  import_order_items?: { create: LineInput[]; deleteMany?: object };
};

// The fixture models commit/rollback and serializes transactions. It cannot
// replace PostgreSQL tests for row locking, SSI or foreign/unique constraints.
function fixture() {
  const state = {
    header: null as import_orders | null,
    items: [] as import_order_items[],
    supplier: {
      id: supplierId,
      code: 'S-001',
      name: 'Supplier',
      tax_code: null,
      email: null,
      phone: null,
      address: null,
      status: entity_status.ACTIVE,
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
    } as suppliers | null,
    products: new Map(
      [productId, otherProductId].map((id, index) => [
        id,
        {
          id,
          code: 'P-' + index,
          name: 'Product ' + index,
          unit: 'pcs',
          status: entity_status.ACTIVE as entity_status,
        },
      ]),
    ),
    receipts: 0,
    failLineWrite: false,
    forcedFailure: '',
    listArgs: undefined as unknown,
  };
  let inTransaction = false;
  let lockedId: unknown;
  let queue = Promise.resolve();
  const requireTransaction = () =>
    assert.equal(
      inTransaction,
      true,
      'database writes and reference checks must use the transaction client',
    );
  const detail = (): ImportOrderDetail => ({
    ...state.header!,
    suppliers: state.supplier!,
    import_order_items: state.items.map((item) => {
      const product = state.products.get(item.product_id)!;

      return {
        ...item,
        products: { id: product.id, code: product.code, name: product.name, unit: product.unit },
      };
    }),
  });
  const findOrder = ({ where }: { where: { id: string } }) =>
    state.header?.id === where.id ? detail() : null;
  const insertLines = (lines: LineInput[]) => {
    if (state.failLineWrite) {
      throw new Error('Simulated line insert failure');
    }

    state.items = lines.map((line) => ({
      ...line,
      id: randomUUID(),
      import_order_id: state.header!.id,
      received_quantity: new Prisma.Decimal(0),
    }));
  };
  const tx = {
    $queryRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
      requireTransaction();
      assert.match(query.join('?'), /FOR UPDATE/);
      lockedId = values[0];

      return [];
    },
    import_orders: {
      findUnique: async (args: { where: { id: string } }) => {
        requireTransaction();
        assert.equal(lockedId, args.where.id);

        return findOrder(args);
      },
      create: async ({ data }: { data: WriteData }) => {
        requireTransaction();
        state.header = {
          id: orderId,
          code: data.code!,
          supplier_id: data.supplier_id!,
          created_by: data.created_by!,
          status: 'DRAFT',
          order_date: data.order_date!,
          expected_date: data.expected_date ?? null,
          note: data.note ?? null,
          total_amount: data.total_amount!,
        };
        insertLines(data.import_order_items!.create);

        return detail();
      },
      update: async ({ where, data }: { where: { id: string }; data: WriteData }) => {
        requireTransaction();
        assert.equal(lockedId, where.id);

        if (!state.header || state.header.id !== where.id) {
          throw knownError('P2025');
        }

        const { import_order_items: lines, ...fields } = data;

        state.header = { ...state.header, ...fields };

        if (lines) {
          assert.deepEqual(lines.deleteMany, {});
          insertLines(lines.create);
        }

        return detail();
      },
    },
    suppliers: {
      findUnique: async () => {
        requireTransaction();

        return state.supplier;
      },
    },
    products: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        requireTransaction();

        return where.id.in.map((id) => state.products.get(id.toLowerCase())).filter(Boolean);
      },
    },
    product_receipts: {
      count: async () => {
        requireTransaction();
        assert.equal(lockedId, state.header!.id);

        return state.receipts;
      },
    },
  };
  const prisma = {
    import_orders: {
      findUnique: async (args: { where: { id: string } }) => findOrder(args),
      findMany: async (args: unknown) => {
        state.listArgs = args;

        return state.header ? [state.header] : [];
      },
      count: async () => (state.header ? 1 : 0),
    },
    $transaction: async (operation: (client: typeof tx) => Promise<unknown>, options: unknown) => {
      const previous = queue;
      let release!: () => void;

      queue = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      const before = {
        header: state.header && { ...state.header },
        items: state.items.map((item) => ({ ...item })),
      };

      try {
        assert.deepEqual(options, { isolationLevel: 'Serializable' });
        inTransaction = true;
        lockedId = undefined;

        if (state.forcedFailure) {
          throw knownError(state.forcedFailure);
        }

        return await operation(tx);
      } catch (error) {
        state.header = before.header;
        state.items = before.items;

        throw error;
      } finally {
        inTransaction = false;
        lockedId = undefined;
        release();
      }
    },
  } as unknown as PrismaService;

  return { state, prisma, service: new ImportOrdersService(prisma) };
}

test('import order creates server-owned header and exact totals, and replaces only supplied draft lines', async () => {
  const { service, state } = fixture();
  const created = await service.create(valid, userId);

  assert.match(created.code, /^IO-[0-9A-F]{24}$/);
  assert.equal(created.createdBy, userId);
  assert.equal(created.status, 'DRAFT');
  assert.equal(created.totalAmount, '11.3888');
  assert.equal(created.items[0]!.receivedQuantity, '0');
  assert.equal(created.items[0]!.remainingQuantity, '1.125');
  assert.equal(created.supplier.id, supplierId);
  const originalLine = created.items[0]!.id;
  const replaced = await service.update(orderId, {
    expectedDate: null,
    note: null,
    items: [{ productId: otherProductId, quantity: '2', unitPrice: '0.1' }],
  });

  assert.equal(replaced.code, created.code);
  assert.equal(replaced.createdBy, userId);
  assert.equal(replaced.totalAmount, '0.2');
  assert.equal(replaced.items.length, 1);
  assert.equal(replaced.items[0]!.product.id, otherProductId);
  assert.notEqual(replaced.items[0]!.id, originalLine);
  assert.equal(replaced.expectedDate, null);
  assert.equal(replaced.note, null);
  assert.equal(state.items.length, 1);
  const unchangedLine = replaced.items[0]!.id;
  const noteOnly = await service.update(orderId, { note: 'New note' });

  assert.equal(noteOnly.items[0]!.id, unchangedLine);
  assert.equal(noteOnly.totalAmount, '0.2');
});

test('import order transaction rolls back header and lines when a nested line write fails', async () => {
  const { service, state } = fixture();

  state.failLineWrite = true;
  await assert.rejects(service.create(valid, userId), /Simulated line insert failure/);
  assert.equal(state.header, null);
  assert.deepEqual(state.items, []);
  state.failLineWrite = false;
  const created = await service.create(valid, userId);

  state.failLineWrite = true;
  await assert.rejects(
    service.update(orderId, {
      note: 'Must roll back',
      items: [{ productId, quantity: '2', unitPrice: '1' }],
    }),
    /Simulated line insert failure/,
  );
  const unchanged = await service.get(orderId);

  assert.equal(unchanged.note, created.note);
  assert.equal(unchanged.totalAmount, created.totalAmount);
  assert.deepEqual(unchanged.items, created.items);
});

test('import order rejects missing/inactive references and invalid merged dates without persisting changes', async () => {
  for (const [kind, status, code] of [
    ['supplier-missing', 404, 'SUPPLIER_NOT_FOUND'],
    ['supplier-inactive', 409, 'SUPPLIER_INACTIVE'],
    ['product-missing', 404, 'PRODUCT_NOT_FOUND'],
    ['product-inactive', 409, 'PRODUCT_INACTIVE'],
  ] as const) {
    const { state, service } = fixture();

    if (kind === 'supplier-missing') {
      state.supplier = null;
    }

    if (kind === 'supplier-inactive') {
      state.supplier!.status = 'INACTIVE';
    }

    if (kind === 'product-missing') {
      state.products.delete(productId);
    }

    if (kind === 'product-inactive') {
      state.products.get(productId)!.status = 'INACTIVE';
    }

    await assert.rejects(service.create(valid, userId), hasCode(status, code));
    assert.equal(state.header, null);
  }

  const { service } = fixture();

  await service.create(valid, userId);
  await assert.rejects(
    service.update(orderId, { orderDate: '2026-11-01' }),
    hasCode(400, 'IMPORT_ORDER_INVALID_DATES'),
  );
  assert.equal((await service.get(orderId)).orderDate, valid.orderDate);
});

test('import order revalidates products and totals at submission/approval and rejects repeated transitions', async () => {
  const { state, service } = fixture();

  await service.create(valid, userId);
  await assert.rejects(service.approve(orderId, {}), hasCode(409, 'IMPORT_ORDER_INVALID_STATUS'));
  state.products.get(productId)!.status = 'INACTIVE';
  await assert.rejects(service.submit(orderId, {}), hasCode(409, 'PRODUCT_INACTIVE'));
  state.products.get(productId)!.status = 'ACTIVE';
  state.header!.total_amount = new Prisma.Decimal('0');
  await assert.rejects(service.submit(orderId, {}), hasCode(409, 'IMPORT_ORDER_TOTAL_MISMATCH'));
  state.header!.total_amount = new Prisma.Decimal('11.3888');
  const submitted = await service.submit(orderId, { note: 'Submitted note' });

  assert.equal(submitted.status, 'SUBMITTED');
  assert.equal(submitted.note, 'Submitted note');
  await assert.rejects(service.submit(orderId, {}), hasCode(409, 'IMPORT_ORDER_INVALID_STATUS'));
  await assert.rejects(
    service.update(orderId, { note: 'Cannot edit' }),
    hasCode(409, 'IMPORT_ORDER_INVALID_STATUS'),
  );
  state.supplier!.status = 'INACTIVE';
  await assert.rejects(service.approve(orderId, {}), hasCode(409, 'SUPPLIER_INACTIVE'));
  state.supplier!.status = 'ACTIVE';
  assert.equal((await service.approve(orderId, {})).status, 'APPROVED');
  await assert.rejects(service.approve(orderId, {}), hasCode(409, 'IMPORT_ORDER_INVALID_STATUS'));
});

test('two simultaneous submits cannot both transition the same draft in the transaction model', async () => {
  const { service } = fixture();

  await service.create(valid, userId);
  const results = await Promise.allSettled([
    service.submit(orderId, {}),
    service.submit(orderId, {}),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  const rejected = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;

  assert.ok(hasCode(409, 'IMPORT_ORDER_INVALID_STATUS')(rejected.reason));
});

test('cancel preserves the reason, rejects received orders and requires outstanding receipts to be cancelled first', async () => {
  for (const status of ['DRAFT', 'SUBMITTED', 'APPROVED'] as const) {
    const { service, state } = fixture();

    await service.create(valid, userId);
    state.header!.status = status;
    assert.equal(
      (await service.cancel(orderId, { reason: 'Supplier cannot deliver' })).note,
      'Original note\nCancellation reason: Supplier cannot deliver',
    );
    await assert.rejects(
      service.cancel(orderId, { reason: 'Again' }),
      hasCode(409, 'IMPORT_ORDER_INVALID_STATUS'),
    );
  }

  for (const status of ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'] as const) {
    const { service, state } = fixture();

    await service.create(valid, userId);
    state.header!.status = status;
    await assert.rejects(
      service.cancel(orderId, { reason: 'No' }),
      hasCode(409, 'IMPORT_ORDER_INVALID_STATUS'),
    );
  }

  const { service, state } = fixture();

  await service.create(valid, userId);
  state.header!.status = 'APPROVED';
  state.receipts = 1;
  await assert.rejects(
    service.cancel(orderId, { reason: 'No' }),
    hasCode(409, 'IMPORT_ORDER_HAS_RECEIPTS'),
  );
  state.receipts = 0;
  state.items[0]!.received_quantity = new Prisma.Decimal('0.125');
  await assert.rejects(
    service.cancel(orderId, { reason: 'No' }),
    hasCode(409, 'IMPORT_ORDER_ALREADY_RECEIVED'),
  );
});

test('import order list builds inclusive date filters and detail exposes remaining quantities as strings', async () => {
  const { service, state } = fixture();

  await service.create(valid, userId);
  const result = await service.list({
    page: 2,
    limit: 10,
    keyword: 'IO-',
    supplierId,
    status: 'DRAFT',
    fromDate: '2026-10-01',
    toDate: '2026-10-31',
  });

  assert.deepEqual(result.meta, { page: 2, limit: 10, total: 1, totalPages: 1 });
  assert.equal('items' in result.data[0]!, false);
  const args = state.listArgs as {
    where: Prisma.import_ordersWhereInput;
    skip: number;
    take: number;
  };

  assert.equal(args.skip, 10);
  assert.equal(args.take, 10);
  assert.deepEqual(args.where.order_date, {
    gte: new Date('2026-10-01T00:00:00.000Z'),
    lte: new Date('2026-10-31T00:00:00.000Z'),
  });
  await assert.rejects(
    service.list({ page: 1, limit: 20, fromDate: '2026-11-01', toDate: '2026-10-01' }),
    hasCode(400, 'IMPORT_ORDER_INVALID_DATE_RANGE'),
  );
  state.items[0]!.received_quantity = new Prisma.Decimal('0.125');
  assert.equal((await service.get(orderId)).items[0]!.remainingQuantity, '1');
  await assert.rejects(service.get(randomUUID()), hasCode(404, 'IMPORT_ORDER_NOT_FOUND'));
});

test('import order translates database conflicts without hiding unexpected failures', async () => {
  const { service, state } = fixture();

  for (const [failure, status, code] of [
    ['P2002', 409, 'IMPORT_ORDER_CONFLICT'],
    ['P2003', 409, 'IMPORT_ORDER_REFERENCE_CHANGED'],
    ['P2025', 404, 'IMPORT_ORDER_NOT_FOUND'],
    ['P2034', 409, 'IMPORT_ORDER_CONCURRENT_MODIFICATION'],
  ] as const) {
    state.forcedFailure = failure;
    await assert.rejects(service.create(valid, userId), hasCode(status, code));
  }
});

test('seven import-order HTTP routes enforce the checklist role matrix, DTOs, response models and workflow', async () => {
  const { prisma, state } = fixture();
  const users = new Map<string, user_role>(
    Object.values(user_role).map((role) => [randomUUID(), role]),
  );
  const db = {
    ...prisma,
    refresh_tokens: {
      findFirst: async ({ where }: { where: { user_id: string } }) =>
        users.has(where.user_id)
          ? {
              users: {
                id: where.user_id,
                username: 'test-user',
                role: users.get(where.user_id),
                status: 'ACTIVE',
              },
            }
          : null,
    },
  };
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ JWT_SECRET: 'test-secret-that-is-at-least-32-characters' })],
      }),
      IdentityModule,
      ProcurementModule,
    ],
  })
    .overrideProvider(PrismaService)
    .useValue(db)
    .compile();
  const app = module.createNestApplication();

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  await app.listen(0, '127.0.0.1');

  try {
    const tokens = app.get(TokenService);
    const actor = (role: user_role) => [...users].find(([, value]) => value === role)![0];
    const headers = (role: user_role) => ({
      'content-type': 'application/json',
      authorization:
        'Bearer ' +
        tokens.sign({
          id: actor(role),
          username: 'test-user',
          role,
          sessionId: randomUUID(),
          accessTokenId: randomUUID(),
        }),
    });
    const base =
      'http://127.0.0.1:' +
      (app.getHttpServer().address() as AddressInfo).port +
      '/api/v1/import-orders';
    const request = (path: string, method: string, role: user_role, body?: unknown) =>
      fetch(base + path, {
        method,
        headers: headers(role),
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });

    assert.equal((await fetch(base)).status, 401);
    assert.equal((await request('', 'GET', 'SALES')).status, 403);
    const empty = await request('', 'GET', 'WAREHOUSE');

    assert.deepEqual(await empty.json(), {
      success: true,
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    assert.equal((await request('', 'POST', 'WAREHOUSE', valid)).status, 403);
    assert.equal(
      (await request('', 'POST', 'PURCHASING', { ...valid, totalAmount: '0' })).status,
      400,
    );
    const created = await request('', 'POST', 'PURCHASING', valid);

    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as {
      success: boolean;
      data: { id: string; createdBy: string; totalAmount: string; status: string };
    };

    assert.equal(createdBody.success, true);
    assert.equal(createdBody.data.createdBy, actor('PURCHASING'));
    assert.equal(createdBody.data.totalAmount, '11.3888');
    assert.equal(createdBody.data.status, 'DRAFT');
    assert.equal((await request('/not-a-uuid', 'GET', 'WAREHOUSE')).status, 400);
    assert.equal((await request('/' + randomUUID(), 'GET', 'WAREHOUSE')).status, 404);
    const updated = await request('/' + orderId, 'PATCH', 'PURCHASING', {
      items: [{ productId, quantity: '2', unitPrice: '0.1' }],
    });

    assert.equal(updated.status, 200);
    assert.equal(
      ((await updated.json()) as { data: { totalAmount: string } }).data.totalAmount,
      '0.2',
    );

    for (const role of ['MANAGER', 'ADMIN', 'WAREHOUSE'] as const) {
      assert.equal((await request('/' + orderId + '/submit', 'POST', role, {})).status, 403);
    }

    assert.equal(
      (await request('/' + orderId + '/submit', 'POST', 'PURCHASING', { status: 'APPROVED' }))
        .status,
      400,
    );
    assert.equal((await request('/' + orderId + '/submit', 'POST', 'PURCHASING')).status, 200);
    assert.equal(state.header!.status, 'SUBMITTED');
    assert.equal((await request('/' + orderId + '/submit', 'POST', 'PURCHASING', {})).status, 409);
    assert.equal(
      (await request('/' + orderId, 'PATCH', 'ADMIN', { note: 'Late edit' })).status,
      409,
    );
    assert.equal((await request('/' + orderId + '/approve', 'POST', 'PURCHASING', {})).status, 403);
    assert.equal(
      (await request('/' + orderId + '/approve', 'POST', 'MANAGER', { note: 'Approved' })).status,
      200,
    );
    assert.equal(state.header!.status, 'APPROVED');
    assert.equal((await request('/' + orderId + '/approve', 'POST', 'MANAGER', {})).status, 409);
    assert.equal(
      (await request('/' + orderId + '/cancel', 'POST', 'ADMIN', { reason: 'No' })).status,
      403,
    );
    assert.equal(
      (await request('/' + orderId + '/cancel', 'POST', 'PURCHASING', { reason: '  ' })).status,
      400,
    );
    const cancelled = await request('/' + orderId + '/cancel', 'POST', 'PURCHASING', {
      reason: 'Supplier cannot deliver',
    });

    assert.equal(cancelled.status, 200);
    assert.equal(
      ((await cancelled.json()) as { data: { note: string } }).data.note,
      'Approved\nCancellation reason: Supplier cannot deliver',
    );
    const detail = await request('/' + orderId, 'GET', 'WAREHOUSE');

    assert.equal(detail.status, 200);
    assert.equal(((await detail.json()) as { data: { status: string } }).data.status, 'CANCELLED');
    const list = await request('', 'GET', 'ADMIN');
    const listed = (await list.json()) as { data: object[]; meta: { total: number } };

    assert.equal(listed.meta.total, 1);
    assert.equal('items' in listed.data[0]!, false);
    assert.equal(
      (await request('?fromDate=2026-11-01&toDate=2026-10-01', 'GET', 'WAREHOUSE')).status,
      400,
    );
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );
    const operations = Object.entries(document.paths)
      .filter(([path]) => path.startsWith('/api/v1/import-orders'))
      .flatMap(([path, methods]) =>
        Object.keys(methods!)
          .filter((method) => ['get', 'post', 'patch'].includes(method))
          .map((method) => method.toUpperCase() + ' ' + path),
      );

    assert.deepEqual(operations.sort(), [
      'GET /api/v1/import-orders',
      'GET /api/v1/import-orders/{id}',
      'PATCH /api/v1/import-orders/{id}',
      'POST /api/v1/import-orders',
      'POST /api/v1/import-orders/{id}/approve',
      'POST /api/v1/import-orders/{id}/cancel',
      'POST /api/v1/import-orders/{id}/submit',
    ]);
    const summary = document.components!.schemas!.ImportOrderResponseModel!;

    assert.ok(
      'properties' in summary &&
        summary.properties?.expectedDate &&
        'type' in summary.properties.expectedDate &&
        summary.properties.expectedDate.type === 'string',
    );
    const supplier = document.components!.schemas!.SupplierResponseModel!;

    assert.ok(
      'properties' in supplier &&
        supplier.properties?.taxCode &&
        'type' in supplier.properties.taxCode &&
        supplier.properties.taxCode.type === 'string',
    );
  } finally {
    await app.close();
  }
});
