import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module.js';
import { ApiExceptionFilter } from '../../common/api-exception.filter.js';
import { PrismaService } from '../../database/prisma.service.js';
import { PasswordResetDelivery } from './password-reset-delivery.service.js';
import { tokenHash } from './session.service.js';

interface UserData {
  id: string;
  businessId: string;
  username: string;
  role: { id: string; code: string };
  business: { id: string; code: string; name: string };
  permissions: string[];
}

interface AuthData {
  accessToken: string;
  refreshToken: string;
  user: UserData;
}

interface BusinessData {
  id: string;
  code: string;
  name: string;
  taxCode: string | null;
}

test('auth and business HTTP flows enforce tenant and session boundaries', async (context) => {
  const databaseUrl = process.env.DATABASE_URL;

  assert.ok(databaseUrl);
  const target = new URL(databaseUrl);

  assert.ok(['localhost', '127.0.0.1'].includes(target.hostname));
  assert.equal(target.port || '5432', '5432');
  assert.equal(target.pathname, '/b2b_system');
  const delivered: { email: string; token: string }[] = [];
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordResetDelivery)
    .useValue({
      assertAvailable() {},
      async send(email: string, token: string) {
        delivered.push({ email, token });
      },
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  const prisma = module.get(PrismaService);
  const suffix = randomUUID().replaceAll('-', '').toUpperCase();
  let codeA = '';
  let codeB = '';
  const firstPassword = 'Initial password!123';
  const changedPassword = 'Changed password!456';
  const resetPassword = 'Reset password!789';
  let authA: AuthData;
  let authB: AuthData;

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const request = async <T = Record<string, unknown>>(
    path: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ) => {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
    const body = (await response.json()) as { success: boolean; data: T; code?: string };

    return { status: response.status, body, cacheControl: response.headers.get('cache-control') };
  };
  const login = (username: string, password: string) =>
    request<AuthData>('/auth/login', {
      method: 'POST',
      body: { username, password },
    });
  const refresh = (refreshToken: string) =>
    request<AuthData>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });

  try {
    await context.test(
      'health is public; new protected routes deny anonymous requests',
      async () => {
        assert.equal((await request('/health')).status, 200);
        assert.equal((await request('/business')).status, 401);
        assert.equal((await request('/auth/me')).status, 401);
      },
    );
    await context.test(
      'registration creates atomic tenant defaults without leaking password hashes',
      async () => {
        const register = (
          businessName: string,
          username = 'OWNER',
          email = `owner_${suffix}_${username.toLowerCase()}@example.test`,
        ) =>
          request<AuthData>('/auth/register-business', {
            method: 'POST',
            body: {
              businessName,
              fullName: 'Test owner',
              username,
              email,
              password: firstPassword,
            },
          });
        const first = await register(`First business ${suffix}`);
        const second = await register(`Second business ${suffix}`, 'SECOND_OWNER');

        assert.equal(first.status, 201, JSON.stringify(first.body));
        assert.equal(second.status, 201, JSON.stringify(second.body));
        assert.equal(first.cacheControl, 'no-store');
        authA = first.body.data;
        authB = second.body.data;
        codeA = authA.user.business.code;
        codeB = authB.user.business.code;
        assert.equal(authA.user.username, 'owner');
        assert.match(codeA, /^BIZ_[A-F0-9]{16}$/);
        assert.match(codeB, /^BIZ_[A-F0-9]{16}$/);
        assert.notEqual(codeA, codeB);
        assert.equal(authA.user.role.code, 'MANAGER');
        assert.equal(JSON.stringify(first.body).includes('passwordHash'), false);
        assert.notEqual(authA.user.businessId, authB.user.businessId);
        const duplicateUsername = await register(`Duplicate username ${suffix}`);
        const duplicateEmail = await register(
          `Duplicate email ${suffix}`,
          'THIRD_OWNER',
          `owner_${suffix}_owner@example.test`,
        );

        assert.equal(duplicateUsername.status, 409);
        assert.equal(duplicateUsername.body.code, 'ACCOUNT_EXISTS');
        assert.equal(duplicateEmail.status, 409);
        assert.equal(duplicateEmail.body.code, 'ACCOUNT_EXISTS');
        assert.equal(await prisma.user.count({ where: { businessId: authA.user.businessId } }), 1);
        assert.equal(
          await prisma.subscription.count({ where: { businessId: authA.user.businessId } }),
          1,
        );
        const stored = await prisma.authSession.findUniqueOrThrow({
          where: { accessTokenHash: tokenHash(authA.accessToken) },
        });

        assert.notEqual(stored.accessTokenHash, authA.accessToken);
        assert.notEqual(stored.refreshTokenHash, authA.refreshToken);
      },
    );
    await context.test(
      'business APIs ignore foreign tenant filters and reject ownership injection',
      async () => {
        const mine = await request<BusinessData>(`/business?businessId=${authB.user.businessId}`, {
          token: authA.accessToken,
        });

        assert.equal(mine.status, 200);
        assert.equal(mine.body.data.id, authA.user.businessId);
        assert.equal(
          (
            await request('/business', {
              method: 'PATCH',
              token: authA.accessToken,
              body: { businessId: authB.user.businessId, name: 'Injected' },
            })
          ).status,
          400,
        );
        assert.equal(
          (await request('/business', { method: 'PATCH', token: authA.accessToken, body: {} }))
            .status,
          400,
        );
        assert.equal(
          (
            await request('/business', {
              method: 'PATCH',
              token: authA.accessToken,
              body: { name: null },
            })
          ).status,
          400,
        );
        const updated = await request<BusinessData>('/business', {
          method: 'PATCH',
          token: authA.accessToken,
          body: { name: 'Updated tenant A', taxCode: 'TAX-A' },
        });

        assert.equal(updated.status, 200);
        assert.equal(updated.body.data.name, 'Updated tenant A');
        const audit = await request<
          {
            businessId: string;
            actorUserId: string;
            before: { name: string };
            after: { name: string };
          }[]
        >('/audit-logs?action=business.update', { token: authA.accessToken });

        assert.equal(audit.status, 200);
        assert.equal(audit.body.data.length, 1);
        assert.equal(audit.body.data[0]!.businessId, authA.user.businessId);
        assert.equal(audit.body.data[0]!.actorUserId, authA.user.id);
        assert.equal(audit.body.data[0]!.after.name, 'Updated tenant A');
        assert.notEqual(audit.body.data[0]!.before.name, 'Updated tenant A');
        assert.equal(JSON.stringify(audit.body).includes(firstPassword), false);
        const foreignAudit = await request<unknown[]>(
          `/audit-logs?resourceId=${authB.user.businessId}`,
          { token: authA.accessToken },
        );

        assert.equal(foreignAudit.status, 200);
        assert.deepEqual(foreignAudit.body.data, []);
        assert.equal(
          (await prisma.business.findUniqueOrThrow({ where: { id: authB.user.businessId } })).name,
          `Second business ${suffix}`,
        );
        const usage = await request('/business/usage', { token: authA.accessToken });
        const limits = await request('/business/limits', { token: authA.accessToken });

        assert.deepEqual(usage.body.data, {
          branches: 1,
          warehouses: 1,
          products: 0,
          employees: 1,
        });
        assert.equal(limits.body.data.active, true);
        assert.equal(limits.body.data.planCode, 'TRIAL');
        assert.equal(limits.body.data.maxBranches, 1);
        const me = await request<UserData>('/auth/me', { token: authA.accessToken });

        assert.equal(Array.isArray(me.body.data), false);
        assert.equal(me.body.data.business.name, 'Updated tenant A');
      },
    );
    await context.test(
      'current role permissions and account status take effect immediately',
      async () => {
        const permission = await prisma.permission.findUniqueOrThrow({
          where: { code: 'business.update' },
        });

        await prisma.rolePermission.deleteMany({
          where: {
            businessId: authB.user.businessId,
            roleId: authB.user.role.id,
            permissionId: permission.id,
          },
        });
        assert.equal(
          (
            await request('/business', {
              method: 'PATCH',
              token: authB.accessToken,
              body: { name: 'Denied' },
            })
          ).status,
          403,
        );
        assert.equal((await request('/business', { token: authB.accessToken })).status, 200);
        await prisma.role.update({
          where: { id: authB.user.role.id },
          data: { status: 'INACTIVE' },
        });
        assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
        await prisma.role.update({ where: { id: authB.user.role.id }, data: { status: 'ACTIVE' } });
        await prisma.business.update({
          where: { id: authB.user.businessId },
          data: { status: 'INACTIVE' },
        });
        assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
        await prisma.business.update({
          where: { id: authB.user.businessId },
          data: { status: 'ACTIVE' },
        });
        await prisma.user.update({ where: { id: authB.user.id }, data: { status: 'INACTIVE' } });
        assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
        await prisma.user.update({ where: { id: authB.user.id }, data: { status: 'ACTIVE' } });
      },
    );
    await context.test(
      'login resolves a unique account by username and returns a generic credential error',
      async () => {
        const wrong = await login('OWNER', 'Incorrect password!');
        const missing = await login(`MISSING_${suffix}`, firstPassword);

        assert.equal(wrong.status, 401);
        assert.equal(missing.status, 401);
        assert.equal(wrong.body.code, missing.body.code);
        const valid = await login('OWNER', firstPassword);

        assert.equal(valid.status, 200);
        assert.equal(valid.body.data.user.businessId, authA.user.businessId);
      },
    );
    await context.test('refresh rotates tokens; only one concurrent refresh succeeds', async () => {
      const old = authA;
      const rotated = await refresh(old.refreshToken);

      assert.equal(rotated.status, 200);
      authA = rotated.body.data;
      assert.equal((await request('/auth/me', { token: old.accessToken })).status, 401);
      assert.equal((await refresh(old.refreshToken)).status, 401);
      const results = await Promise.all([refresh(authA.refreshToken), refresh(authA.refreshToken)]);

      assert.deepEqual(results.map((result) => result.status).sort(), [200, 401]);
      authA = results.find((result) => result.status === 200)!.body.data;
      assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 200);
    });
    await context.test('logout revokes access and refresh credentials', async () => {
      assert.equal(
        (await request('/auth/logout', { method: 'POST', token: authA.accessToken })).status,
        200,
      );
      assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
      assert.equal((await refresh(authA.refreshToken)).status, 401);
      authA = (await login('OWNER', firstPassword)).body.data;
    });
    await context.test(
      'changing password revokes every session and rejects the old password',
      async () => {
        const otherSession = (await login('OWNER', firstPassword)).body.data;

        assert.equal(
          (
            await request('/auth/change-password', {
              method: 'POST',
              token: authA.accessToken,
              body: { currentPassword: 'Incorrect password!', newPassword: changedPassword },
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await request('/auth/change-password', {
              method: 'POST',
              token: authA.accessToken,
              body: { currentPassword: firstPassword, newPassword: changedPassword },
            })
          ).status,
          200,
        );
        assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
        assert.equal((await request('/auth/me', { token: otherSession.accessToken })).status, 401);
        assert.equal((await refresh(otherSession.refreshToken)).status, 401);
        assert.equal((await login('OWNER', firstPassword)).status, 401);
        const changed = await login('OWNER', changedPassword);

        assert.equal(changed.status, 200);
        authA = changed.body.data;
      },
    );
    await context.test('reset tokens are private, single-use and revoke all sessions', async () => {
      const forgot = (email: string) =>
        request('/auth/forgot-password', { method: 'POST', body: { businessCode: codeA, email } });
      const unknown = await forgot('unknown@example.test');
      const known = await forgot(`owner_${suffix}_owner@example.test`);

      assert.equal(known.status, 202);
      assert.deepEqual(known.body, unknown.body);
      assert.equal(delivered.length, 1);
      const oldToken = delivered[0]!.token;

      await forgot(`owner_${suffix}_owner@example.test`);
      const token = delivered[1]!.token;

      assert.equal(JSON.stringify(known.body).includes(token), false);
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token: oldToken, newPassword: resetPassword },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token, newPassword: resetPassword },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token, newPassword: resetPassword },
          })
        ).status,
        400,
      );
      assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
      assert.equal((await login('OWNER', changedPassword)).status, 401);
      const reset = await login('OWNER', resetPassword);

      assert.equal(reset.status, 200);
      authA = reset.body.data;
      await forgot(`owner_${suffix}_owner@example.test`);
      const expiredToken = delivered[2]!.token;

      await prisma.passwordResetToken.update({
        where: { tokenHash: tokenHash(expiredToken) },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token: expiredToken, newPassword: firstPassword },
          })
        ).status,
        400,
      );
    });
    await context.test(
      'expired access can refresh; expired refresh credentials cannot',
      async () => {
        await prisma.authSession.update({
          where: { accessTokenHash: tokenHash(authA.accessToken) },
          data: { accessExpiresAt: new Date(Date.now() - 1000) },
        });
        assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
        const rotated = await refresh(authA.refreshToken);

        assert.equal(rotated.status, 200);
        authA = rotated.body.data;
        await prisma.authSession.update({
          where: { accessTokenHash: tokenHash(authA.accessToken) },
          data: {
            accessExpiresAt: new Date(Date.now() - 2000),
            refreshExpiresAt: new Date(Date.now() - 1000),
          },
        });
        assert.equal((await refresh(authA.refreshToken)).status, 401);
      },
    );
  } finally {
    try {
      const businesses = await prisma.business.findMany({
        where: {
          OR: [codeA, codeB].map((code) => ({
            code: { equals: code, mode: 'insensitive' as const },
          })),
        },
        select: { id: true },
      });
      const businessId = { in: businesses.map((business) => business.id) };

      await prisma.$transaction(async (transaction) => {
        await transaction.authSession.deleteMany({ where: { businessId } });
        await transaction.passwordResetToken.deleteMany({ where: { businessId } });
        await transaction.auditLog.deleteMany({ where: { businessId } });
        await transaction.user.deleteMany({ where: { businessId } });
        await transaction.rolePermission.deleteMany({ where: { businessId } });
        await transaction.role.deleteMany({ where: { businessId } });
        await transaction.businessSetting.deleteMany({ where: { businessId } });
        await transaction.warehouse.deleteMany({ where: { businessId } });
        await transaction.branch.deleteMany({ where: { businessId } });
        await transaction.subscription.deleteMany({ where: { businessId } });
        await transaction.business.deleteMany({ where: { id: businessId } });
      });
      assert.equal(await prisma.business.count({ where: { id: businessId } }), 0);
    } finally {
      await app.close();
    }
  }
});
