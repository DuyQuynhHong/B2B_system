import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { user_role, user_status } from '../../../../../generated/prisma/enums.js';
import { CatalogAccessGuard } from './catalog-access.guard.js';
import { ProductsController } from '../../products/products.controller.js';

const guard = new CatalogAccessGuard(new Reflector());
const principal = { id: 'user-1', role: user_role.MANAGER, status: user_status.ACTIVE };

function context(user: unknown, handler: Function): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => ProductsController,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

test('catalog denies requests without a verified active principal', () => {
  assert.throws(
    () => guard.canActivate(context(undefined, ProductsController.prototype.list)),
    UnauthorizedException,
  );
  assert.throws(
    () =>
      guard.canActivate(
        context({ ...principal, status: user_status.LOCKED }, ProductsController.prototype.list),
      ),
    UnauthorizedException,
  );
});

test('catalog allows authenticated reads but restricts writes', () => {
  const sales = { ...principal, role: user_role.SALES };

  assert.equal(guard.canActivate(context(sales, ProductsController.prototype.list)), true);
  assert.throws(
    () => guard.canActivate(context(sales, ProductsController.prototype.create)),
    ForbiddenException,
  );
  assert.equal(guard.canActivate(context(principal, ProductsController.prototype.create)), true);
});
