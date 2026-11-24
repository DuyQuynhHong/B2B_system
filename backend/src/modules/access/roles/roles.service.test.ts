import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Principal } from '../../retail/retail.types.js';
import { RolesService } from './roles.service.js';

const principal: Principal = {
  sessionId: 'session',
  userId: 'user',
  businessId: 'business',
  branchId: null,
  permissions: ['roles.write'],
};

function setup(options: { users?: number; isSystem?: boolean } = {}) {
  const calls: string[] = [];
  const role = { id: 'role', businessId: 'business', isSystem: options.isSystem ?? false };
  const transaction = {
    user: { count: async () => options.users ?? 0 },
    rolePermission: {
      deleteMany: async () => {
        calls.push('permissions');

        return { count: 2 };
      },
    },
    role: {
      deleteMany: async () => {
        calls.push('role');

        return { count: 1 };
      },
    },
  };
  const transactions = {
    run: async (
      _principal: unknown,
      input: unknown,
      _options: unknown,
      action: (context: unknown, tx: unknown) => Promise<unknown>,
    ) => action({ principal, ...(input as object) }, transaction),
  };
  const core = { get: async () => role, safe: (value: unknown) => value };
  const catalogRules = {
    mutableRole: (value: typeof role) => {
      if (value.isSystem) {
        throw new Error('System role');
      }
    },
  };
  const service = new RolesService(transactions as never, core as never, catalogRules as never);

  return { calls, service };
}

test('role deletion removes permissions before the unused custom role', async () => {
  const { calls, service } = setup();

  assert.deepEqual(await service.deleteRole(principal, 'role'), {
    id: 'role',
    businessId: 'business',
    isSystem: false,
  });
  assert.deepEqual(calls, ['permissions', 'role']);
});

test('role deletion keeps roles assigned to employees', async () => {
  const { calls, service } = setup({ users: 1 });

  await assert.rejects(service.deleteRole(principal, 'role'));
  assert.deepEqual(calls, []);
});

test('role deletion keeps system roles', async () => {
  const { calls, service } = setup({ isSystem: true });

  await assert.rejects(service.deleteRole(principal, 'role'));
  assert.deepEqual(calls, []);
});
