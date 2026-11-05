import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CustomerGroupsRepository } from './customer-groups.repository.js';
import { CustomerGroupsService } from './customer-groups.service.js';

test('customer groups service paginates repository results', async () => {
  const rows = [{ id: 'group-1', name: 'VIP', description: null }];
  let querySeen: unknown;
  const repository = {
    findPage: async (query: unknown) => {
      querySeen = query;

      return { rows, total: 21 };
    },
  } as unknown as CustomerGroupsRepository;
  const query = { page: 2, limit: 10, keyword: 'VIP' };

  const result = await new CustomerGroupsService(repository).list(query);

  assert.equal(querySeen, query);
  assert.equal(result.data, rows);
  assert.deepEqual(result.meta, { page: 2, limit: 10, total: 21, totalPages: 3 });
});

test('customer groups service forwards create and update to repository', async () => {
  const calls: unknown[][] = [];
  const created = { id: 'group-1', name: 'VIP', description: 'Priority' };
  const repository = {
    create: async (...args: unknown[]) => {
      calls.push(['create', ...args]);

      return created;
    },
    update: async (...args: unknown[]) => {
      calls.push(['update', ...args]);

      return created;
    },
  } as unknown as CustomerGroupsRepository;
  const service = new CustomerGroupsService(repository);
  const createDto = { name: 'VIP', description: 'Priority' };
  const updateDto = { name: 'Gold' };

  assert.equal(await service.create(createDto), created);
  assert.equal(await service.update('group-1', updateDto), created);
  assert.deepEqual(calls, [
    ['create', createDto],
    ['update', 'group-1', updateDto],
  ]);
});
