import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import { QuotationsController } from './quotations/quotations.controller.js';
import { QuotationsService } from './quotations/quotations.service.js';
import { SalesOrdersController } from './sales-orders/sales-orders.controller.js';
import { SalesOrdersService } from './sales-orders/sales-orders.service.js';
import { StockReservationsController } from '../inventory/stock-reservations/stock-reservations.controller.js';
import { StockReservationsService } from '../inventory/stock-reservations/stock-reservations.service.js';
import {
  DeliveriesController,
  OrderDeliveriesController,
} from '../fulfillment/deliveries/deliveries.controller.js';
import { DeliveriesService } from '../fulfillment/deliveries/deliveries.service.js';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const allRoles = ['SALES', 'WAREHOUSE', 'DELIVERY', 'PURCHASING', 'ACCOUNTANT', 'MANAGER', 'ADMIN'];
const salesWrite = ['SALES', 'MANAGER'];
const salesRead = [...salesWrite, 'ADMIN'];
const orderRead = ['SALES', 'WAREHOUSE', 'ACCOUNTANT', 'MANAGER', 'ADMIN'];
const reservationRead = ['SALES', 'WAREHOUSE', 'MANAGER', 'ADMIN'];
const deliveryWrite = ['WAREHOUSE', 'SALES', 'MANAGER'];
const deliveryRead = [...deliveryWrite, 'DELIVERY', 'ADMIN'];

test('30 sales/stock/delivery routes enforce the seven-role matrix, standard envelopes, DTOs and Swagger', async () => {
  let calls = 0;
  const data = () => {
    calls++;

    return { id };
  };
  const list = () => {
    calls++;

    return paginate([{ id }], 1, 1, 20);
  };
  const tokens = new TokenService(
    new ConfigService({ JWT_SECRET: 'test-secret-that-is-at-least-32-characters' }),
  );
  const module = await Test.createTestingModule({
    controllers: [
      QuotationsController,
      SalesOrdersController,
      StockReservationsController,
      DeliveriesController,
      OrderDeliveriesController,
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
        provide: QuotationsService,
        useValue: {
          list,
          get: data,
          create: data,
          update: data,
          send: data,
          accept: data,
          reject: data,
          cancel: data,
        },
      },
      {
        provide: SalesOrdersService,
        useValue: {
          list,
          get: data,
          create: data,
          update: data,
          stockCheck: data,
          confirm: data,
          allocate: data,
          cancel: data,
          complete: data,
          paymentSummary: data,
        },
      },
      { provide: StockReservationsService, useValue: { list, get: data, release: data } },
      {
        provide: DeliveriesService,
        useValue: {
          list,
          get: data,
          create: data,
          update: data,
          prepare: data,
          ship: data,
          deliver: data,
          fail: data,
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
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  await app.listen(0, '127.0.0.1');

  try {
    const base =
      'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port + '/api/v1';
    const call = (method: string, path: string, body?: object, role?: string) =>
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
                    role,
                    username: 'tester',
                    sessionId: 'session',
                    accessTokenId: 'access',
                  }),
              }
            : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    const quote = {
      customerId: id,
      validFrom: '2026-11-05',
      validUntil: '2026-12-05',
      items: [{ productId: id, quantity: '2' }],
    };
    const order = {
      customerId: id,
      shippingAddressId: id,
      orderDate: '2026-11-05',
      quotationId: id,
    };
    const delivery = { items: [{ saleOrderItemId: id, quantity: '2' }] };
    const reason = { reason: 'Customer rescheduled' };
    const routes: Array<[string, string, object | undefined, string[], number]> = [
      ['GET', '/quotations', undefined, salesRead, 200],
      ['GET', '/quotations/' + id, undefined, salesRead, 200],
      ['POST', '/quotations', quote, salesWrite, 201],
      ['PATCH', '/quotations/' + id, { note: null }, salesWrite, 200],
      ['POST', '/quotations/' + id + '/send', undefined, salesWrite, 200],
      ['POST', '/quotations/' + id + '/accept', undefined, salesWrite, 200],
      ['POST', '/quotations/' + id + '/reject', reason, salesWrite, 200],
      ['POST', '/quotations/' + id + '/cancel', reason, salesWrite, 200],
      ['GET', '/sales-orders', undefined, orderRead, 200],
      ['GET', '/sales-orders/' + id, undefined, orderRead, 200],
      ['POST', '/sales-orders', order, salesWrite, 201],
      ['PATCH', '/sales-orders/' + id, { paymentDueDate: null }, salesWrite, 200],
      ['GET', '/sales-orders/' + id + '/stock-check', undefined, salesWrite, 200],
      [
        'POST',
        '/sales-orders/' + id + '/confirm',
        { reservationStrategy: 'FULL_ONLY' },
        salesWrite,
        200,
      ],
      [
        'POST',
        '/sales-orders/' + id + '/allocate-stock',
        undefined,
        ['SALES', 'WAREHOUSE', 'MANAGER'],
        200,
      ],
      ['POST', '/sales-orders/' + id + '/cancel', reason, salesWrite, 200],
      ['POST', '/sales-orders/' + id + '/complete', undefined, salesWrite, 200],
      [
        'GET',
        '/sales-orders/' + id + '/payment-summary',
        undefined,
        ['SALES', 'ACCOUNTANT', 'MANAGER', 'ADMIN'],
        200,
      ],
      ['GET', '/stock-reservations', undefined, reservationRead, 200],
      ['GET', '/stock-reservations/' + id, undefined, reservationRead, 200],
      [
        'POST',
        '/stock-reservations/' + id + '/release',
        reason,
        ['SALES', 'WAREHOUSE', 'MANAGER'],
        200,
      ],
      ['GET', '/deliveries', undefined, deliveryRead, 200],
      ['GET', '/deliveries/' + id, undefined, deliveryRead, 200],
      ['POST', '/sales-orders/' + id + '/deliveries', delivery, deliveryWrite, 201],
      ['PATCH', '/deliveries/' + id, { assignedTo: null }, deliveryWrite, 200],
      ['POST', '/deliveries/' + id + '/prepare', undefined, ['WAREHOUSE'], 200],
      ['POST', '/deliveries/' + id + '/ship', undefined, ['WAREHOUSE'], 200],
      [
        'POST',
        '/deliveries/' + id + '/deliver',
        { receivedBy: 'Buyer' },
        ['DELIVERY', 'WAREHOUSE'],
        200,
      ],
      ['POST', '/deliveries/' + id + '/fail', reason, ['DELIVERY', 'WAREHOUSE'], 200],
      ['POST', '/deliveries/' + id + '/cancel', reason, deliveryWrite, 200],
    ];

    assert.equal(routes.length, 30);

    for (const [method, path, body, roles, status] of routes) {
      assert.equal((await call(method, path, body)).status, 401, `${method} ${path} anonymous`);

      for (const role of allRoles) {
        const result = await call(method, path, body, role);

        assert.equal(
          result.status,
          roles.includes(role) ? status : 403,
          `${method} ${path} ${role}`,
        );
        const response = (await result.json()) as {
          success: boolean;
          data?: unknown;
          meta?: unknown;
        };

        assert.equal(response.success, roles.includes(role));

        if (roles.includes(role)) {
          assert.ok(response.data);

          if (method === 'GET' && !path.includes(id)) {
            assert.ok(response.meta);
          }
        }
      }
    }

    const before = calls;

    for (const [method, path, body, role] of [
      ['POST', '/quotations', { ...quote, totalAmount: '1' }, 'SALES'],
      ['POST', '/quotations', { ...quote, items: [[]] }, 'SALES'],
      ['PATCH', '/quotations/' + id, { customerId: id }, 'SALES'],
      ['POST', '/sales-orders', { ...order, createdBy: id }, 'SALES'],
      ['PATCH', '/sales-orders/' + id, { items: null }, 'SALES'],
      ['POST', '/sales-orders/' + id + '/confirm', { reservationStrategy: 'ANY' }, 'SALES'],
      ['POST', '/sales-orders/' + id + '/allocate-stock', { warehouseId: id }, 'WAREHOUSE'],
      ['POST', '/stock-reservations/' + id + '/release', { reason: '  ' }, 'SALES'],
      ['POST', '/sales-orders/' + id + '/deliveries', { ...delivery, batchNo: '1' }, 'WAREHOUSE'],
      ['POST', '/sales-orders/' + id + '/deliveries', { items: [[]] }, 'WAREHOUSE'],
      ['POST', '/deliveries/' + id + '/ship', { status: 'SHIPPED' }, 'WAREHOUSE'],
      [
        'POST',
        '/deliveries/' + id + '/deliver',
        { receivedBy: 'Buyer', deliveredAt: '2026-11-05T12:00:00+07' },
        'DELIVERY',
      ],
    ] as const) {
      assert.equal((await call(method, path, body, role)).status, 400, path);
    }

    assert.equal(calls, before, 'invalid input never reaches a service');
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());

    assert.equal(
      Object.values(document.paths).reduce(
        (count, item) =>
          count +
          Object.keys(item ?? {}).filter((key) => ['get', 'post', 'patch'].includes(key)).length,
        0,
      ),
      30,
    );

    for (const [method, path, , , status] of routes) {
      const specPath = path.replace(id, '{id}');
      const key =
        specPath.endsWith('/deliveries') && method === 'POST'
          ? specPath.replace('{id}', '{salesOrderId}')
          : specPath;
      const operation =
        document.paths['/api/v1' + key]?.[method.toLowerCase() as 'get' | 'post' | 'patch'];

      assert.ok(operation?.responses?.[String(status)], `${method} ${key} response schema`);
    }
  } finally {
    await app.close();
  }
});
