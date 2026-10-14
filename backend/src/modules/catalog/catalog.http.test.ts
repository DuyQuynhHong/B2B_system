import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AddressInfo } from 'node:net';
import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { entity_status, user_role, user_status } from '../../../generated/prisma/enums.js';
import { ApiExceptionFilter } from '../../common/api-exception.filter.js';
import { ApiResponseInterceptor } from '../../common/api-response.interceptor.js';
import { PrismaService } from '../../database/prisma.service.js';
import { ProductCategoriesController } from './categories/categories.controller.js';
import { ProductCategoriesService } from './categories/categories.service.js';
import { ProductsController } from './products/products.controller.js';
import { ProductsService } from './products/products.service.js';
import { CatalogAccessGuard } from './shared/guards/catalog-access.guard.js';

test('catalog routes, response envelopes, validation and Swagger match the nine-API contract', async () => {
  const category = { id: '11111111-1111-4111-8111-111111111111', name: 'Hardware', description: null, status: entity_status.ACTIVE };
  const prisma = {
    product_categories: {
      findMany: async () => [category],
      count: async () => 1,
      create: async () => category,
    },
  } as unknown as PrismaService;
  const module = await Test.createTestingModule({
    controllers: [ProductCategoriesController, ProductsController],
    providers: [
      ProductCategoriesService, ProductsService, CatalogAccessGuard,
      { provide: PrismaService, useValue: prisma },
    ],
  }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.use((request: { headers: Record<string, string | undefined>; user?: unknown }, _response: unknown, next: () => void) => {
    const role = request.headers['x-test-role'];
    if (role && Object.values(user_role).includes(role as user_role)) {
      request.user = { id: 'verified-test-user', role, status: user_status.ACTIVE };
    }
    next();
  });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  await app.listen(0, '127.0.0.1');

  try {
    const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    const anonymous = await fetch(`${base}/api/v1/product-categories`);
    assert.equal(anonymous.status, 401);

    const listed = await fetch(`${base}/api/v1/product-categories?page=1&limit=10`, {
      headers: { 'x-test-role': 'SALES' },
    });
    assert.equal(listed.status, 200);
    assert.deepEqual(await listed.json(), {
      success: true,
      data: [category],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    const denied = await fetch(`${base}/api/v1/product-categories`, {
      method: 'POST', headers: { 'x-test-role': 'SALES', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Tools' }),
    });
    assert.equal(denied.status, 403);

    const invalid = await fetch(`${base}/api/v1/product-categories`, {
      method: 'POST', headers: { 'x-test-role': 'MANAGER', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Tools', unknown: true }),
    });
    assert.equal(invalid.status, 400);

    const created = await fetch(`${base}/api/v1/product-categories`, {
      method: 'POST', headers: { 'x-test-role': 'MANAGER', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Hardware' }),
    });
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { success: true, data: category });

    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const catalogOperations = Object.entries(document.paths).flatMap(([path, operations]) =>
      Object.entries(operations ?? {})
        .filter(([method]) => ['get', 'post', 'patch'].includes(method))
        .map(([method]) => `${method.toUpperCase()} ${path}`));
    assert.deepEqual(catalogOperations.sort(), [
      'GET /api/v1/product-categories',
      'GET /api/v1/products',
      'GET /api/v1/products/{id}',
      'PATCH /api/v1/product-categories/{id}',
      'PATCH /api/v1/product-categories/{id}/status',
      'PATCH /api/v1/products/{id}',
      'PATCH /api/v1/products/{id}/status',
      'POST /api/v1/product-categories',
      'POST /api/v1/products',
    ]);
  } finally {
    await app.close();
  }
});
