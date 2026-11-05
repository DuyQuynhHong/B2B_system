import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiExceptionFilter } from '../../../common/api-exception.filter.js';
import { ApiResponseInterceptor } from '../../../common/api-response.interceptor.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { IdentityModule } from '../../identity/identity.module.js';
import { TokenService } from '../../identity/auth/token.service.js';
import { InventoryModule } from '../inventory.module.js';
import { entity_status } from '../../../../generated/prisma/enums.js';

const warehouse = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'WH-001',
  name: 'Main warehouse',
  address: 'Actual address',
  status: entity_status.ACTIVE,
};

test('warehouse modules expose exactly two APIs with authentication, manager updates and recoverable configuration errors', async () => {
  let rows = [{ ...warehouse }];
  const prisma = {
    refresh_tokens: {
      findFirst: async ({ where }: { where: { user_id: string } }) => ({
        users: {
          id: where.user_id,
          username: where.user_id.toLowerCase(),
          role: where.user_id,
          status: 'ACTIVE',
        },
      }),
    },
    warehouses: {
      count: async () => rows.length,
      findMany: async ({ where, take }: { where?: { status: string }; take: number }) =>
        rows.filter((row) => !where || row.status === where.status).slice(0, take),
      update: async ({ where, data }: { where: { id: string }; data: object }) => {
        const row = rows.find((row) => row.id === where.id)!;

        Object.assign(row, data);

        return row;
      },
    },
    $transaction: async (callback: (client: unknown) => unknown) => callback(prisma),
  };
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ JWT_SECRET: 'test-secret-that-is-at-least-32-characters' })],
      }),
      IdentityModule,
      InventoryModule,
    ],
  })
    .overrideProvider(PrismaService)
    .useValue(prisma)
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
    const headers = (role: string) => ({
      authorization:
        'Bearer ' +
        tokens.sign({
          id: role,
          username: role,
          role,
          sessionId: 'test-session',
          accessTokenId: 'test-access',
        }),
      'content-type': 'application/json',
    });
    const base =
      'http://127.0.0.1:' +
      (app.getHttpServer().address() as AddressInfo).port +
      '/api/v1/warehouse';
    const patch = (role: string, body: unknown) =>
      fetch(base, { method: 'PATCH', headers: headers(role), body: JSON.stringify(body) });

    assert.equal((await fetch(base)).status, 401);
    const read = await fetch(base, { headers: headers('SALES') });

    assert.equal(read.status, 200);
    assert.deepEqual(await read.json(), { success: true, data: warehouse });

    for (const role of ['SALES', 'WAREHOUSE', 'PURCHASING', 'ACCOUNTANT', 'DELIVERY']) {
      assert.equal((await patch(role, { name: 'Forbidden' })).status, 403);
    }

    assert.equal((await patch('MANAGER', { name: null })).status, 400);
    assert.equal((await patch('ADMIN', { warehouseId: warehouse.id })).status, 400);
    const changed = await patch('MANAGER', { name: ' Renamed ' });

    assert.equal(changed.status, 200);
    assert.deepEqual(await changed.json(), {
      success: true,
      data: { ...warehouse, name: 'Renamed' },
    });
    assert.equal((await patch('ADMIN', { status: 'INACTIVE' })).status, 200);
    const inactive = await fetch(base, { headers: headers('WAREHOUSE') });

    assert.equal(((await inactive.json()) as { data: { status: string } }).data.status, 'INACTIVE');
    assert.equal((await patch('ADMIN', { status: 'ACTIVE' })).status, 200);
    rows = [];
    const missing = await fetch(base, { headers: headers('SALES') });

    assert.equal(missing.status, 503);
    assert.equal(((await missing.json()) as { code: string }).code, 'WAREHOUSE_NOT_CONFIGURED');
    assert.equal((await patch('ADMIN', { name: 'Cannot create' })).status, 503);
    rows = [{ ...warehouse }, { ...warehouse, id: '22222222-2222-4222-8222-222222222222' }];
    const ambiguous = await fetch(base, { headers: headers('SALES') });

    assert.equal(ambiguous.status, 409);
    assert.equal(((await ambiguous.json()) as { code: string }).code, 'WAREHOUSE_AMBIGUOUS');
    assert.equal((await patch('ADMIN', { name: 'Cannot select' })).status, 409);
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );

    assert.deepEqual(Object.keys(document.paths['/api/v1/warehouse']!).sort(), ['get', 'patch']);
    assert.equal(
      Object.keys(document.paths).filter((path) => path.startsWith('/api/v1/warehouse')).length,
      1,
    );
    const response = document.components!.schemas!.WarehouseDataResponseModel!;

    assert.ok('properties' in response && response.properties?.data);
  } finally {
    await app.close();
  }
});
