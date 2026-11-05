import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { CanActivate, ExecutionContext, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiResponseInterceptor } from '../../../common/api-response.interceptor.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import type { AuthenticatedRequest } from '../common/identity.types.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  username: 'sales',
  role: 'SALES',
  status: 'ACTIVE',
  sessionId: 'session-id',
  accessTokenId: 'access-token-id',
};

class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    request.user = user as AuthenticatedRequest['user'];

    return true;
  }
}

test('auth API exposes all seven routes, validates input and forwards the authenticated user', async () => {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const result = { marker: 'auth-result' };
  const service = Object.fromEntries(
    ['login', 'me', 'changePassword', 'logout', 'forgotPassword', 'resetPassword', 'refresh'].map(
      (method) => [
        method,
        (...args: unknown[]) => {
          calls.push({ method, args });

          return result;
        },
      ],
    ),
  ) as unknown as AuthService;

  const module = await Test.createTestingModule({
    controllers: [AuthController],
    providers: [{ provide: AuthService, useValue: service }],
  })
    .overrideGuard(AuthGuard)
    .useClass(TestAuthGuard)
    .compile();
  const app = module.createNestApplication();

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  await app.listen(0, '127.0.0.1');

  const request = async (path: string, init?: RequestInit) => {
    const port = (app.getHttpServer().address() as AddressInfo).port;

    return fetch(`http://127.0.0.1:${port}/api/v1${path}`, init);
  };
  const post = (path: string, body: object) =>
    request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  try {
    const invalidLogin = await post('/auth/login', { username: 'x', password: 'short' });

    assert.equal(invalidLogin.status, 400);
    assert.equal(calls.length, 0, 'invalid DTO must not reach AuthService');

    const refreshToken = 'r'.repeat(32);
    const resetToken = 't'.repeat(32);
    const cases: Array<{ method: string; path: string; body?: object; expectedArgs: unknown[] }> = [
      {
        method: 'login',
        path: '/auth/login',
        body: { username: 'sales', password: 'password123' },
        expectedArgs: [{ username: 'sales', password: 'password123' }],
      },
      { method: 'me', path: '/auth/me', expectedArgs: [user] },
      {
        method: 'changePassword',
        path: '/auth/change-password',
        body: { currentPassword: 'password123', newPassword: 'NewPassword123' },
        expectedArgs: [user, { currentPassword: 'password123', newPassword: 'NewPassword123' }],
      },
      {
        method: 'logout',
        path: '/auth/logout',
        body: { refreshToken },
        expectedArgs: [user, { refreshToken }],
      },
      {
        method: 'forgotPassword',
        path: '/auth/forgot-password',
        body: { email: 'sales@example.com' },
        expectedArgs: [{ email: 'sales@example.com' }],
      },
      {
        method: 'resetPassword',
        path: `/auth/reset-password/${resetToken}`,
        body: { token: resetToken, newPassword: 'NewPassword123' },
        expectedArgs: [resetToken, { token: resetToken, newPassword: 'NewPassword123' }],
      },
      {
        method: 'refresh',
        path: '/auth/refresh',
        body: { refreshToken },
        expectedArgs: [{ refreshToken }],
      },
    ];

    for (const item of cases) {
      const response = item.body ? await post(item.path, item.body) : await request(item.path);

      assert.ok(response.ok, `${item.method} returned ${response.status}`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { success: true, data: result });
      const call = calls.at(-1);

      assert.equal(call?.method, item.method);
      assert.deepEqual(JSON.parse(JSON.stringify(call?.args)), item.expectedArgs);
    }

    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const operations = Object.entries(document.paths)
      .flatMap(([path, methods]) =>
        Object.keys(methods ?? {})
          .filter((method) => ['get', 'post'].includes(method))
          .map((method) => `${method.toUpperCase()} ${path}`),
      )
      .sort();

    assert.deepEqual(operations, [
      'GET /api/v1/auth/me',
      'POST /api/v1/auth/change-password',
      'POST /api/v1/auth/forgot-password',
      'POST /api/v1/auth/login',
      'POST /api/v1/auth/logout',
      'POST /api/v1/auth/refresh',
      'POST /api/v1/auth/reset-password/{token}',
    ]);
  } finally {
    await app.close();
  }
});
