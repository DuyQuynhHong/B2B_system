import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ApiExceptionFilter } from '../../common/api-exception.filter.js';
import { ApiResponseInterceptor } from '../../common/api-response.interceptor.js';
import { PrismaService } from '../../database/prisma.service.js';
import { IdentityModule } from '../identity/identity.module.js';
import { TokenService } from '../identity/auth/token.service.js';
import { PricingModule } from './pricing.module.js';
import { PriceListsService } from './price-lists/price-lists.service.js';
import { DiscountPoliciesService } from './discount-policies/discount-policies.service.js';
import { PricingResolveService } from './resolve/pricing-resolve.service.js';

test('pricing HTTP rejects null updates before persistence, enforces roles and returns resolve as 200', async () => {
  let calls = 0;
  const service = {
    update: () => {
      calls++;

      return { id: 'saved' };
    },
    setStatus: () => {
      calls++;

      return { status: 'ACTIVE' };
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
      PricingModule,
    ],
  })
    .overrideProvider(PrismaService)
    .useValue({
      refresh_tokens: {
        findFirst: async ({ where }: { where: { user_id: string } }) => ({
          users: {
            id: where.user_id,
            username: 'test',
            role: where.user_id,
            status: 'ACTIVE',
          },
        }),
      },
    })
    .overrideProvider(PriceListsService)
    .useValue(service)
    .overrideProvider(DiscountPoliciesService)
    .useValue(service)
    .overrideProvider(PricingResolveService)
    .useValue({ resolve: () => ({ customerId: 'customer', items: [] }) })
    .compile();
  const app = module.createNestApplication();

  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  await app.listen(0, '127.0.0.1');

  try {
    const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;
    const tokens = app.get(TokenService);
    const request = (path: string, method: string, body: object, role?: string) =>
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
                    username: 'test',
                    role,
                    sessionId: 'session',
                    accessTokenId: 'access',
                  }),
              }
            : {}),
        },
        body: JSON.stringify(body),
      });
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    assert.equal((await request('/price-lists/' + id, 'PATCH', {})).status, 401);
    assert.equal((await request('/price-lists/' + id, 'PATCH', {}, 'WAREHOUSE')).status, 403);

    for (const resource of ['price-lists', 'discount-policies']) {
      for (const field of resource === 'price-lists'
        ? ['name', 'startDate']
        : ['name', 'startDate', 'discountType', 'discountValue']) {
        const result = await request(`/${resource}/${id}`, 'PATCH', { [field]: null }, 'SALES');

        assert.equal(result.status, 400);
        const body = (await result.json()) as { code: string; details: string[] };

        assert.equal(body.code, 'VALIDATION_ERROR');
        assert.ok(body.details.some((message) => message.includes(field)));
      }

      assert.equal(
        (await request(`/${resource}/${id}/status`, 'PATCH', { status: 'ACTIVE' }, 'SALES')).status,
        403,
      );
    }

    assert.equal(calls, 0);
    assert.equal(
      (await request('/price-lists/' + id, 'PATCH', { customerId: null }, 'SALES')).status,
      200,
    );
    assert.equal(
      (
        await request(
          '/discount-policies/' + id + '/status',
          'PATCH',
          { status: 'ACTIVE' },
          'MANAGER',
        )
      ).status,
      200,
    );
    const resolved = await request(
      '/pricing/resolve',
      'POST',
      { customerId: id, items: [{ productId: id, quantity: '1' }] },
      'SALES',
    );

    assert.equal(resolved.status, 200);
    assert.deepEqual(await resolved.json(), {
      success: true,
      data: { customerId: 'customer', items: [] },
    });
  } finally {
    await app.close();
  }
});
