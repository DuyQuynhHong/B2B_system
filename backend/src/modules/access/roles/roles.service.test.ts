import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import type { Principal } from '../../retail/retail.types.js';
import { RolesService } from './roles.service.js';

const principal: Principal = {
  sessionId: 'session',
  userId: 'user',
  businessId: 'business',
  branchId: null,
  permissions: ['roles.write'],
};

function setup(options: { users?: number; systemCode?: string; existingPermission?: string } = {}) {
  const calls: string[] = [];
  const role = {
    id: 'role',
    businessId: 'business',
    isSystem: Boolean(options.systemCode),
    code: options.systemCode ?? 'CUSTOM',
  };
  const transaction = {
    user: { count: async () => options.users ?? 0 },
    permission: {
      findMany: async ({ where }: { where: { code: { in: string[] } } }) =>
        where.code.in.map((code) => ({ id: code, code })),
    },
    rolePermission: {
      findMany: async () =>
        options.existingPermission ? [{ permissionId: options.existingPermission }] : [],
      createMany: async () => {
        calls.push('replace');
      },
      deleteMany: async () => {
        calls.push('permissions');

        return { count: 2 };
      },
    },
    role: {
      update: async ({ data }: { data: { name: string } }) => {
        calls.push('update');

        return { ...role, ...data };
      },
      deleteMany: async () => {
        calls.push('role');

        return { count: 1 };
      },
    },
  };
  const transactions = {
    run: async (
      actor: Principal,
      input: unknown,
      _options: unknown,
      action: (context: unknown, tx: unknown) => Promise<unknown>,
    ) => action({ principal: actor, ...(input as object) }, transaction),
  };
  const core = {
    get: async () => role,
    safe: (value: unknown) => value,
    model: () => transaction.role,
  };
  const service = new RolesService(transactions as never, core as never, {} as never);

  return { calls, service };
}

function hasErrorCode(code: string) {
  return (error: unknown) =>
    error instanceof HttpException && (error.getResponse() as { code?: string }).code === code;
}

test('role deletion removes permissions before the unused custom role', async () => {
  const { calls, service } = setup();

  assert.deepEqual(await service.deleteRole(principal, 'role'), {
    id: 'role',
    businessId: 'business',
    isSystem: false,
    code: 'CUSTOM',
  });
  assert.deepEqual(calls, ['permissions', 'role']);
});

test('role deletion keeps roles assigned to employees', async () => {
  const { calls, service } = setup({ users: 1 });

  await assert.rejects(service.deleteRole(principal, 'role'), hasErrorCode('ROLE_IN_USE'));
  assert.deepEqual(calls, []);
});

test('role deletion keeps built-in location roles needed for handovers', async () => {
  const { calls, service } = setup({ systemCode: 'BRANCH_MANAGER' });

  await assert.rejects(service.deleteRole(principal, 'role'), hasErrorCode('ROLE_REQUIRED'));
  assert.deepEqual(calls, []);
});

test('role deletion allows an unused system accountant role', async () => {
  const { calls, service } = setup({ systemCode: 'ACCOUNTANT' });

  await service.deleteRole(principal, 'role');
  assert.deepEqual(calls, ['permissions', 'role']);
});

const editor: Principal = {
  ...principal,
  permissions: ['roles.write', 'roles.permissions', 'products.read'],
};

test('role update saves system role metadata and scoped permissions together', async () => {
  const { calls, service } = setup({ systemCode: 'BRANCH_MANAGER' });
  const result = await service.updateRole(editor, 'role', {
    name: 'Quản lý cửa hàng',
    permissionCodes: ['products.read'],
  });

  assert.equal((result as { name: string }).name, 'Quản lý cửa hàng');
  assert.deepEqual(calls, ['permissions', 'replace', 'update']);
});

test('role update protects the whole-chain role and rejects location-scoped editors', async () => {
  const owner = setup({ systemCode: 'MANAGER' });
  const branch = setup({ systemCode: 'BRANCH_MANAGER' });

  await assert.rejects(
    owner.service.updateRole(editor, 'role', { name: 'New' }),
    hasErrorCode('SYSTEM_ROLE_IMMUTABLE'),
  );
  await assert.rejects(
    branch.service.updateRole({ ...editor, branchId: 'branch' }, 'role', { name: 'New' }),
    hasErrorCode('SYSTEM_ROLE_IMMUTABLE'),
  );
  assert.deepEqual(owner.calls, []);
  assert.deepEqual(branch.calls, []);
});

test('role update requires explicit permission to change grants and respects the role scope', async () => {
  const { calls, service } = setup({ systemCode: 'BRANCH_MANAGER' });

  await assert.rejects(
    service.updateRole(principal, 'role', { permissionCodes: [] }),
    hasErrorCode('PERMISSION_DENIED'),
  );
  await assert.rejects(
    service.updateRole(editor, 'role', { permissionCodes: ['roles.write'] }),
    hasErrorCode('PERMISSION_ESCALATION'),
  );
  assert.deepEqual(calls, []);
});

test('role update preserves an existing legacy grant outside the effective scope', async () => {
  const { calls, service } = setup({ systemCode: 'WAREHOUSE', existingPermission: 'orders.read' });

  await service.updateRole(editor, 'role', { permissionCodes: ['orders.read', 'products.read'] });
  assert.deepEqual(calls, ['permissions', 'replace']);
});
