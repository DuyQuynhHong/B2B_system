import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';

test('role guard distinguishes missing authentication, forbidden access and allowed roles', () => {
  const guard = new RolesGuard({ getAllAndOverride: () => ['ADMIN'] } as unknown as Reflector);
  const context = (user?: { role: string }) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  assert.throws(
    () => guard.canActivate(context()),
    (error) => error instanceof HttpException && error.getStatus() === 401,
  );
  assert.throws(
    () => guard.canActivate(context({ role: 'SALES' })),
    (error) => error instanceof HttpException && error.getStatus() === 403,
  );
  assert.equal(guard.canActivate(context({ role: 'ADMIN' })), true);
});
