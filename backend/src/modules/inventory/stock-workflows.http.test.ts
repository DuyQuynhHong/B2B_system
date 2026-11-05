import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiExceptionFilter } from '../../common/api-exception.filter.js';
import { ApiResponseInterceptor } from '../../common/api-response.interceptor.js';
import { AuthGuard } from '../../common/auth.guard.js';
import { paginate } from '../../common/paginated-result.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuthRepository } from '../identity/auth/auth.repository.js';
import { TokenService } from '../identity/auth/token.service.js';
import {
  InventoryController,
  InventoryTransactionsController,
  ProductInventoryController,
} from './stock/inventory.controller.js';
import { InventoryService } from './stock/inventory.service.js';
import { ProductReceiptsController } from '../procurement/product-receipts/product-receipts.controller.js';
import { ProductReceiptsService } from '../procurement/product-receipts/product-receipts.service.js';
import { SaleRequestsController } from '../sales/sale-requests/sale-requests.controller.js';
import { SaleRequestsService } from '../sales/sale-requests/sale-requests.service.js';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const allRoles = ['ADMIN', 'MANAGER', 'SALES', 'PURCHASING', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT'];
const inventoryRead = ['SALES', 'WAREHOUSE', 'PURCHASING', 'MANAGER', 'ADMIN'];
const receiptRead = ['WAREHOUSE', 'PURCHASING', 'MANAGER', 'ADMIN'];
const saleRead = ['SALES', 'MANAGER', 'ADMIN'];
const createReceipt = {
  importOrderId: id,
  receivedDate: '2026-11-03',
  items: [{ importOrderItemId: id, quantity: '2' }],
};
const createRequest = {
  requestedByContactId: id,
  requestedDate: '2026-11-03',
  items: [{ productId: id, quantity: '2' }],
};

test('all 19 stock/receipt/request routes enforce seven-role permissions, validation and Swagger contracts', async () => {
  let calls = 0;
  const value = { id };
  const data = () => {
    calls++;

    return value;
  };
  const list = () => {
    calls++;

    return paginate([value], 1, 1, 20);
  };
  const tokens = new TokenService(
    new ConfigService({ JWT_SECRET: 'test-secret-that-is-at-least-32-characters' }),
  );
  const module = await Test.createTestingModule({
    controllers: [
      InventoryController,
      InventoryTransactionsController,
      ProductInventoryController,
      ProductReceiptsController,
      SaleRequestsController,
    ],
    providers: [
      AuthGuard,
      AuthRepository,
      { provide: TokenService, useValue: tokens },
      {
        provide: PrismaService,
        useValue: {
          refresh_tokens: {
            findFirst: async ({ where }: { where: { user_id: string } }) => ({
              users: {
                id: where.user_id,
                role: where.user_id,
                username: 'tester',
                status: 'ACTIVE',
              },
            }),
          },
        },
      },
      {
        provide: InventoryService,
        useValue: {
          list,
          get: data,
          transactions: list,
          checkAvailability: () => {
            calls++;

            return [value];
          },
        },
      },
      {
        provide: ProductReceiptsService,
        useValue: { list, get: data, create: data, update: data, post: data, cancel: data },
      },
      {
        provide: SaleRequestsService,
        useValue: {
          list,
          get: data,
          create: data,
          update: data,
          submit: data,
          approve: data,
          reject: data,
          cancel: data,
        },
      },
    ],
  }).compile();
  const app = module.createNestApplication();

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  await app.listen(0, '127.0.0.1');

  try {
    const base =
      'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port + '/api/v1';
    const call = (method: string, path: string, body: object | undefined, role?: string) =>
      fetch(base + path, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(role
            ? {
                authorization:
                  'Bearer ' +
                  tokens.sign({
                    id: role,
                    username: 'tester',
                    role,
                    sessionId: 'session',
                    accessTokenId: 'access',
                  }),
              }
            : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const routes: Array<[string, string, object | undefined, string[], number]> = [
      ['GET', '/inventory', undefined, inventoryRead, 200],
      ['GET', '/inventory/' + id, undefined, inventoryRead, 200],
      ['GET', '/products/' + id + '/inventory', undefined, inventoryRead, 200],
      [
        'POST',
        '/inventory/check-availability',
        { items: [{ productId: id, quantity: '2' }] },
        saleRead,
        200,
      ],
      ['GET', '/inventory-transactions', undefined, ['WAREHOUSE', 'MANAGER', 'ADMIN'], 200],
      ['GET', '/product-receipts', undefined, receiptRead, 200],
      ['GET', '/product-receipts/' + id, undefined, receiptRead, 200],
      ['POST', '/product-receipts', createReceipt, ['WAREHOUSE'], 201],
      ['PATCH', '/product-receipts/' + id, { note: null }, ['WAREHOUSE'], 200],
      ['POST', '/product-receipts/' + id + '/post', {}, ['WAREHOUSE'], 200],
      [
        'POST',
        '/product-receipts/' + id + '/cancel',
        { reason: 'Test reason' },
        ['WAREHOUSE', 'MANAGER'],
        200,
      ],
      ['GET', '/sale-requests', undefined, saleRead, 200],
      ['GET', '/sale-requests/' + id, undefined, saleRead, 200],
      ['POST', '/sale-requests', createRequest, saleRead, 201],
      ['PATCH', '/sale-requests/' + id, { note: null }, saleRead, 200],
      ['POST', '/sale-requests/' + id + '/submit', {}, ['SALES'], 200],
      ['POST', '/sale-requests/' + id + '/approve', {}, ['SALES', 'MANAGER'], 200],
      [
        'POST',
        '/sale-requests/' + id + '/reject',
        { reason: 'Test reason' },
        ['SALES', 'MANAGER'],
        200,
      ],
      [
        'POST',
        '/sale-requests/' + id + '/cancel',
        { reason: 'Test reason' },
        ['SALES', 'MANAGER'],
        200,
      ],
    ];

    assert.equal(routes.length, 19);

    for (const [method, path, body, roles, status] of routes) {
      assert.equal((await call(method, path, body)).status, 401, `${method} ${path} anonymous`);

      for (const role of allRoles) {
        const result = await call(method, path, body, role);

        assert.equal(
          result.status,
          roles.includes(role) ? status : 403,
          `${method} ${path}: ${role}`,
        );
        const response = (await result.json()) as {
          success: boolean;
          data?: unknown;
          meta?: unknown;
        };

        assert.equal(response.success, roles.includes(role));

        if (roles.includes(role)) {
          assert.ok(response.data);
        }
      }
    }

    const before = calls;

    for (const [method, path, body, role] of [
      ['POST', '/product-receipts', { ...createReceipt, receivedBy: id }, 'WAREHOUSE'],
      ['PATCH', '/product-receipts/' + id, { items: null }, 'WAREHOUSE'],
      ['POST', '/product-receipts/' + id + '/post', { status: 'POSTED' }, 'WAREHOUSE'],
      ['POST', '/sale-requests', { ...createRequest, status: 'APPROVED' }, 'SALES'],
      ['POST', '/sale-requests/' + id + '/reject', { reason: '  ' }, 'SALES'],
    ] as const) {
      const result = await call(method, path, body, role);

      assert.equal(result.status, 400);
      assert.equal(((await result.json()) as { code: string }).code, 'VALIDATION_ERROR');
    }

    assert.equal(calls, before);
    assert.equal(
      (await call('POST', '/sale-requests/' + id + '/submit', undefined, 'SALES')).status,
      200,
    );
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const count = Object.values(document.paths).reduce(
      (n, item) => n + ['get', 'post', 'patch'].filter((key) => item && key in item).length,
      0,
    );

    assert.equal(count, 19);
    const availability =
      document.paths['/api/v1/inventory/check-availability']!.post!.responses!['200']!;

    assert.ok('content' in availability);
    const schema = availability.content!['application/json']!.schema!;

    assert.ok(
      'properties' in schema && schema.properties?.data && 'type' in schema.properties.data,
    );
    assert.equal(schema.properties.data.type, 'array');
    assert.equal(schema.properties.meta, undefined);
  } finally {
    await app.close();
  }
});
