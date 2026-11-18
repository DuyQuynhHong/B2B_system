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
import { StockAdjustmentsController } from '../inventory/stock-adjustments/stock-adjustments.controller.js';
import { StockAdjustmentsService } from '../inventory/stock-adjustments/stock-adjustments.service.js';
import { SaleReturnsController } from '../fulfillment/sale-returns/sale-returns.controller.js';
import { SaleReturnsService } from '../fulfillment/sale-returns/sale-returns.service.js';
import { InvoicesController, DeliveryInvoicesController } from './invoices/invoices.controller.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { ReportsController, DashboardController } from '../reporting/reports.controller.js';
import { ReportsService } from '../reporting/reports.service.js';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const allRoles = ['SALES', 'WAREHOUSE', 'DELIVERY', 'PURCHASING', 'ACCOUNTANT', 'MANAGER', 'ADMIN'];
const stockRead = ['WAREHOUSE', 'MANAGER', 'ADMIN'];
const returnRead = ['SALES', 'WAREHOUSE', 'MANAGER', 'ADMIN'];
const returnWrite = ['SALES', 'MANAGER'];
const invoiceRead = ['ACCOUNTANT', 'SALES', 'MANAGER', 'ADMIN'];
const invoiceWrite = ['ACCOUNTANT', 'MANAGER'];
const managers = ['MANAGER', 'ADMIN'];

test('all 25 new APIs enforce seven-role permissions, authentication, validation, envelopes and Swagger', async () => {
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
      StockAdjustmentsController,
      SaleReturnsController,
      InvoicesController,
      DeliveryInvoicesController,
      ReportsController,
      DashboardController,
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
        provide: StockAdjustmentsService,
        useValue: {
          list,
          get: data,
          create: data,
          update: data,
          submit: data,
          post: data,
          cancel: data,
        },
      },
      {
        provide: SaleReturnsService,
        useValue: {
          list,
          get: data,
          create: data,
          submit: data,
          receive: data,
          complete: data,
          cancel: data,
        },
      },
      {
        provide: InvoicesService,
        useValue: { list, get: data, create: data, update: data, issue: data, void: data },
      },
      {
        provide: ReportsService,
        useValue: {
          sales: data,
          purchases: data,
          inventory: data,
          receivables: data,
          overview: data,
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
    const adjustment = { reason: 'Counted stock', items: [{ productId: id, actualQuantity: '2' }] };
    const saleReturn = {
      salesOrderId: id,
      reason: 'Damaged carton',
      items: [{ saleOrderItemId: id, quantity: '1', condition: 'RESALABLE' }],
    };
    const dates = { invoiceDate: '2026-11-01', dueDate: '2026-12-01' };
    const reason = { reason: 'No longer needed' };
    const dateQuery = '?fromDate=2026-11-01&toDate=2026-11-30';
    const routes: Array<[string, string, object | undefined, string[], number]> = [
      ['GET', '/stock-adjustments', undefined, stockRead, 200],
      ['GET', '/stock-adjustments/' + id, undefined, stockRead, 200],
      ['POST', '/stock-adjustments', adjustment, ['WAREHOUSE'], 201],
      ['PATCH', '/stock-adjustments/' + id, { reason: 'Recount' }, ['WAREHOUSE'], 200],
      ['POST', '/stock-adjustments/' + id + '/submit-approval', {}, ['WAREHOUSE'], 200],
      ['POST', '/stock-adjustments/' + id + '/post', {}, ['WAREHOUSE', 'MANAGER'], 200],
      ['POST', '/stock-adjustments/' + id + '/cancel', reason, ['WAREHOUSE', 'MANAGER'], 200],
      ['GET', '/sale-returns', undefined, returnRead, 200],
      ['GET', '/sale-returns/' + id, undefined, returnRead, 200],
      ['POST', '/sale-returns', saleReturn, returnWrite, 201],
      ['POST', '/sale-returns/' + id + '/submit-approval', {}, ['SALES'], 200],
      ['POST', '/sale-returns/' + id + '/receive', {}, ['WAREHOUSE'], 200],
      ['POST', '/sale-returns/' + id + '/complete', {}, returnWrite, 200],
      ['POST', '/sale-returns/' + id + '/cancel', reason, returnWrite, 200],
      ['GET', '/invoices', undefined, invoiceRead, 200],
      ['GET', '/invoices/' + id, undefined, invoiceRead, 200],
      ['POST', '/deliveries/' + id + '/invoices', dates, invoiceWrite, 201],
      ['PATCH', '/invoices/' + id, dates, invoiceWrite, 200],
      ['POST', '/invoices/' + id + '/issue', {}, invoiceWrite, 200],
      ['POST', '/invoices/' + id + '/void', reason, invoiceWrite, 200],
      ['GET', '/dashboard/overview', undefined, managers, 200],
      ['GET', '/reports/sales' + dateQuery, undefined, managers, 200],
      ['GET', '/reports/purchases' + dateQuery, undefined, managers, 200],
      ['GET', '/reports/inventory', undefined, stockRead, 200],
      ['GET', '/reports/receivables', undefined, ['ACCOUNTANT', 'MANAGER', 'ADMIN'], 200],
    ];

    for (const [method, path, body, roles, expected] of routes) {
      assert.equal((await call(method, path, body)).status, 401, method + ' ' + path);

      for (const role of allRoles) {
        const response = await call(method, path, body, role);

        assert.equal(
          response.status,
          roles.includes(role) ? expected : 403,
          `${method} ${path} ${role}`,
        );
        const envelope = (await response.json()) as {
          success: boolean;
          data?: unknown;
          meta?: unknown;
        };

        assert.equal(envelope.success, roles.includes(role));

        if (roles.includes(role)) {
          assert.ok(envelope.data);

          if (
            ['/stock-adjustments', '/sale-returns', '/invoices'].includes(path) &&
            method === 'GET'
          ) {
            assert.ok(envelope.meta);
          }
        }
      }
    }

    const before = calls;

    for (const [method, path, body, role] of [
      ['POST', '/stock-adjustments', { ...adjustment, status: 'APPROVED' }, 'WAREHOUSE'],
      [
        'POST',
        '/sale-returns',
        { ...saleReturn, items: [{ saleOrderItemId: 123, quantity: '1', condition: 'RESALABLE' }] },
        'SALES',
      ],
      ['POST', '/sale-returns/' + id + '/receive', { quantity: '999' }, 'WAREHOUSE'],
      ['POST', '/stock-adjustments/' + id + '/post', { approvedBy: id }, 'WAREHOUSE'],
      ['POST', '/deliveries/' + id + '/invoices', { ...dates, totalAmount: '1' }, 'ACCOUNTANT'],
      ['POST', '/invoices/' + id + '/issue', { status: 'PAID' }, 'ACCOUNTANT'],
      ['GET', '/reports/sales', undefined, 'MANAGER'],
      ['GET', '/reports/inventory?lowStock=yes', undefined, 'WAREHOUSE'],
      ['GET', '/invoices/not-a-uuid', undefined, 'ACCOUNTANT'],
    ] as const) {
      assert.equal((await call(method, path, body, role)).status, 400, path);
    }

    assert.equal(calls, before, 'invalid bodies never reach services');
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());

    assert.equal(
      Object.values(document.paths).reduce(
        (count, item) =>
          count +
          Object.keys(item ?? {}).filter((key) => ['get', 'post', 'patch'].includes(key)).length,
        0,
      ),
      25,
    );

    for (const [method, path, , , expected] of routes) {
      const key = path
        .split('?')[0]!
        .replace(id, path.startsWith('/deliveries/') ? '{deliveryId}' : '{id}');
      const operation =
        document.paths['/api/v1' + key]?.[method.toLowerCase() as 'get' | 'post' | 'patch'];

      assert.ok(operation?.responses?.[String(expected)], method + ' ' + key);
    }
  } finally {
    await app.close();
  }
});
