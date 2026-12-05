import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AUTH_RATE_LIMIT,
  PUBLIC_ROUTE,
  REQUIRED_PERMISSIONS,
} from '../../common/auth.decorators.js';
import { AuthGuard } from './auth.guard.js';
import { AuthRateGuard } from './auth-rate.guard.js';
import { isLocationScoped, type AuthPrincipal, type AuthRequest } from './auth.types.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { CatalogRules } from '../retail/catalog-rules.service.js';
import type { RetailCore } from '../retail/retail-core.service.js';
import type { Transaction } from '../retail/retail.types.js';
import { SupportController } from '../support/support.controller.js';
import type { PasswordService } from './password.service.js';
import type { SessionService } from './session.service.js';

function executionContext(handler: () => void, request: AuthRequest) {
  return {
    getHandler: () => handler,
    getClass: () => class TestController {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

test('protected routes deny anonymous access and require every declared permission', async () => {
  const handler = () => {};
  const request: AuthRequest = { headers: {} };
  const sessions = {
    authenticate: async () => ({
      sessionId: 'session',
      userId: 'user',
      businessId: 'business',
      branchId: null,
      permissions: ['business.read'],
    }),
  } as unknown as SessionService;
  const guard = new AuthGuard(new Reflector(), sessions);
  const context = executionContext(handler, request);

  await assert.rejects(
    () => guard.canActivate(context),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 401,
  );
  request.headers.authorization = `Bearer ${'a'.repeat(43)}`;
  Reflect.defineMetadata(REQUIRED_PERMISSIONS, ['business.read', 'business.update'], handler);
  await assert.rejects(
    () => guard.canActivate(context),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  );
  Reflect.defineMetadata(REQUIRED_PERMISSIONS, ['business.read'], handler);
  assert.equal(await guard.canActivate(context), true);
  assert.equal(request.principal?.businessId, 'business');
});

test('explicit public routes bypass authentication', async () => {
  const handler = () => {};

  Reflect.defineMetadata(PUBLIC_ROUTE, true, handler);
  const guard = new AuthGuard(new Reflector(), {
    authenticate: async () => {
      throw new Error('Unexpected authentication');
    },
  } as unknown as SessionService);

  assert.equal(await guard.canActivate(executionContext(handler, { headers: {} })), true);
});

test('delegated employee administration cannot change an account with broader permissions', async () => {
  const principal: AuthPrincipal = {
    sessionId: 'session',
    userId: 'delegate',
    businessId: 'business',
    branchId: null,
    permissions: ['users.reset-password'],
  };
  const transaction = {
    role: {
      findFirstOrThrow: async () => ({
        code: 'CUSTOM',
        rolePermissions: [{ permissions: { code: 'roles.permissions' } }],
      }),
    },
  } as unknown as Transaction;
  const roles = new CatalogRules({} as RetailCore, {} as PasswordService);

  await assert.rejects(
    roles.manageUser({ roleId: 'role' }, principal, transaction),
    (error) => error instanceof HttpException && error.getStatus() === 403,
  );
  await roles.manageUser(
    { roleId: 'role' },
    { ...principal, isBusinessManager: true },
    transaction,
  );
});

test('support tickets are limited to the requester unless the session is a whole-chain manager', () => {
  const scopes: unknown[] = [];
  const prisma = {
    supportTicket: { findMany: ({ where }: { where: unknown }) => scopes.push(where) },
  } as unknown as PrismaService;
  const controller = new SupportController(prisma);
  const principal: AuthPrincipal = {
    sessionId: 'session',
    userId: 'employee',
    businessId: 'business',
    branchId: null,
    permissions: [],
  };
  const warehouse = { ...principal, warehouseId: 'warehouse', isBusinessManager: true };

  assert.equal(isLocationScoped(warehouse), true);
  controller.list(principal);
  controller.list(warehouse);
  controller.list({ ...principal, isBusinessManager: true });
  assert.deepEqual(scopes, [
    { businessId: 'business', createdById: 'employee' },
    { businessId: 'business', createdById: 'employee' },
    { businessId: 'business' },
  ]);
});

test('public auth routes have independent bounded rate limits by action and IP', () => {
  const handler = () => {};

  Reflect.defineMetadata(AUTH_RATE_LIMIT, 'register', handler);
  const guard = new AuthRateGuard(new Reflector());
  const request = { headers: {}, ip: '127.0.0.1' };
  const context = executionContext(handler, request);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(guard.canActivate(context), true);
  }

  assert.throws(
    () => guard.canActivate(context),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 429,
  );
  assert.equal(
    guard.canActivate(executionContext(handler, { headers: {}, ip: '127.0.0.2' })),
    true,
  );
});
