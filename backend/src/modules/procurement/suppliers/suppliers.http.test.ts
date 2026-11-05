import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { entity_status, user_role, user_status } from '../../../../generated/prisma/enums.js';
import { ApiExceptionFilter } from '../../../common/api-exception.filter.js';
import { ApiResponseInterceptor } from '../../../common/api-response.interceptor.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { AuthRepository } from '../../identity/auth/auth.repository.js';
import { TokenService } from '../../identity/auth/token.service.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { SuppliersController } from './suppliers.controller.js';
import { SuppliersService } from './suppliers.service.js';

test('supplier HTTP contract has five guarded routes and the standard envelopes', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const row = {
    id,
    code: 'S-001',
    name: 'Acme',
    tax_code: null,
    email: null,
    phone: null,
    address: null,
    status: entity_status.ACTIVE,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-02T00:00:00.000Z'),
  };
  const response = {
    id,
    code: 'S-001',
    name: 'Acme',
    taxCode: null,
    email: null,
    phone: null,
    address: null,
    status: entity_status.ACTIVE,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };
  const tokens = new TokenService(
    new ConfigService({ JWT_SECRET: 'test-secret-that-is-at-least-32-characters' }),
  );
  const bearer = (role: user_role) =>
    `Bearer ${tokens.sign({
      id: role,
      username: role.toLowerCase(),
      role,
      sessionId: 'test-session',
      accessTokenId: 'test-access',
    })}`;
  const prisma = {
    suppliers: {
      findMany: async () => [row],
      count: async () => 1,
      findUnique: async () => row,
      create: async () => row,
      update: async ({ data }: { data: { status?: entity_status } }) => ({ ...row, ...data }),
    },
  } as unknown as PrismaService;
  const module = await Test.createTestingModule({
    controllers: [SuppliersController],
    providers: [
      SuppliersService,
      AuthGuard,
      RolesGuard,
      { provide: TokenService, useValue: tokens },
      {
        provide: AuthRepository,
        useValue: {
          findSessionForAccess: async (_session: string, role: user_role) => ({
            users: { id: role, username: role.toLowerCase(), role, status: user_status.ACTIVE },
          }),
        },
      },
      { provide: PrismaService, useValue: prisma },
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
    const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1/suppliers`;

    assert.equal((await fetch(base)).status, 401);
    assert.equal(
      (await fetch(base, { headers: { authorization: bearer(user_role.SALES) } })).status,
      403,
    );

    const listed = await fetch(base, { headers: { authorization: bearer(user_role.PURCHASING) } });

    assert.equal(listed.status, 200);
    assert.deepEqual(await listed.json(), {
      success: true,
      data: [response],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    const detail = await fetch(`${base}/${id}`, {
      headers: { authorization: bearer(user_role.PURCHASING) },
    });

    assert.equal(detail.status, 200);
    assert.deepEqual(await detail.json(), { success: true, data: response });
    assert.equal(
      (
        await fetch(`${base}/not-a-uuid`, {
          headers: { authorization: bearer(user_role.PURCHASING) },
        })
      ).status,
      400,
    );

    const invalid = await fetch(base, {
      method: 'POST',
      headers: { authorization: bearer(user_role.PURCHASING), 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'S-001', name: 'Acme', unknown: true }),
    });

    assert.equal(invalid.status, 400);

    const created = await fetch(base, {
      method: 'POST',
      headers: { authorization: bearer(user_role.PURCHASING), 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'S-001', name: 'Acme' }),
    });

    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { success: true, data: response });

    const updated = await fetch(`${base}/${id}`, {
      method: 'PATCH',
      headers: { authorization: bearer(user_role.PURCHASING), 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Acme' }),
    });

    assert.equal(updated.status, 200);
    assert.deepEqual(await updated.json(), { success: true, data: response });

    const deniedStatus = await fetch(`${base}/${id}/status`, {
      method: 'PATCH',
      headers: { authorization: bearer(user_role.PURCHASING), 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'INACTIVE' }),
    });

    assert.equal(deniedStatus.status, 403);

    const changed = await fetch(`${base}/${id}/status`, {
      method: 'PATCH',
      headers: { authorization: bearer(user_role.MANAGER), 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'INACTIVE' }),
    });

    assert.equal(changed.status, 200);
    assert.deepEqual(await changed.json(), {
      success: true,
      data: { ...response, status: entity_status.INACTIVE },
    });

    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const operations = Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item ?? {})
        .filter(([method]) => ['get', 'post', 'patch'].includes(method))
        .map(([method]) => `${method.toUpperCase()} ${path}`),
    );

    assert.deepEqual(operations.sort(), [
      'GET /api/v1/suppliers',
      'GET /api/v1/suppliers/{id}',
      'PATCH /api/v1/suppliers/{id}',
      'PATCH /api/v1/suppliers/{id}/status',
      'POST /api/v1/suppliers',
    ]);
  } finally {
    await app.close();
  }
});
