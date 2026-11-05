import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PositionsRepository } from './positions.repository.js';
import { PositionsService } from './positions.service.js';

test('positions service paginates repository results', async () => {
  const rows = [{ id: 'position-1', name: 'Director' }];
  let querySeen: unknown;
  const repository = {
    findPage: async (query: unknown) => {
      querySeen = query;

      return { rows, total: 11 };
    },
  } as unknown as PositionsRepository;
  const query = { page: 2, limit: 5, keyword: 'Director' };

  const result = await new PositionsService(repository).list(query);

  assert.equal(querySeen, query);
  assert.equal(result.data, rows);
  assert.deepEqual(result.meta, { page: 2, limit: 5, total: 11, totalPages: 3 });
});

test('positions service forwards create and update to repository', async () => {
  const calls: unknown[][] = [];
  const position = { id: 'position-1', name: 'Director' };
  const repository = {
    create: async (...args: unknown[]) => {
      calls.push(['create', ...args]);

      return position;
    },
    update: async (...args: unknown[]) => {
      calls.push(['update', ...args]);

      return position;
    },
  } as unknown as PositionsRepository;
  const service = new PositionsService(repository);
  const createDto = { name: 'Director' };
  const updateDto = { name: 'Manager' };

  assert.equal(await service.create(createDto), position);
  assert.equal(await service.update('position-1', updateDto), position);
  assert.deepEqual(calls, [
    ['create', createDto],
    ['update', 'position-1', updateDto],
  ]);
});
