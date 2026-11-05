import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { CustomersRepository } from './customers.repository.js';
import { CustomersService } from './customers.service.js';

const hasCode = (code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === 404 &&
  (error.getResponse() as { code?: string }).code === code;

test('customers service paginates repository results and preserves filters', async () => {
  const rows = [{ id: 'customer-1', code: 'CUS001', name: 'Acme' }];
  let querySeen: unknown;
  const repository = {
    findPage: async (query: unknown) => {
      querySeen = query;

      return { rows, total: 41 };
    },
  } as unknown as CustomersRepository;
  const query = { page: 3, limit: 20, keyword: 'Acme', status: 'ACTIVE' as const };

  const result = await new CustomersService(repository).list(query);

  assert.equal(querySeen, query);
  assert.equal(result.data, rows);
  assert.deepEqual(result.meta, { page: 3, limit: 20, total: 41, totalPages: 3 });
});

test('customers service returns details and receivables when customer exists', async () => {
  const customer = { id: 'customer-1', code: 'CUS001', name: 'Acme' };
  const receivables = { customerId: 'customer-1', totalReceivable: 500 };
  const repository = {
    findDetail: async (id: string) => (id === customer.id ? customer : null),
    getReceivables: async (id: string) => (id === customer.id ? receivables : null),
  } as unknown as CustomersRepository;
  const service = new CustomersService(repository);

  assert.equal(await service.detail(customer.id), customer);
  assert.equal(await service.receivables(customer.id), receivables);
});

test('customers service maps missing details and receivables to CUSTOMER_NOT_FOUND', async () => {
  const repository = {
    findDetail: async () => null,
    getReceivables: async () => null,
  } as unknown as CustomersRepository;
  const service = new CustomersService(repository);

  await assert.rejects(service.detail('missing'), hasCode('CUSTOMER_NOT_FOUND'));
  await assert.rejects(service.receivables('missing'), hasCode('CUSTOMER_NOT_FOUND'));
});

test('customers service forwards create, update and status changes to repository', async () => {
  const calls: unknown[][] = [];
  const customer = { id: 'customer-1', code: 'CUS001', name: 'Acme' };
  const repository = {
    create: async (...args: unknown[]) => {
      calls.push(['create', ...args]);

      return customer;
    },
    update: async (...args: unknown[]) => {
      calls.push(['update', ...args]);

      return customer;
    },
    setStatus: async (...args: unknown[]) => {
      calls.push(['setStatus', ...args]);

      return customer;
    },
  } as unknown as CustomersRepository;
  const service = new CustomersService(repository);
  const createDto = { code: 'CUS001', name: 'Acme' };
  const updateDto = { name: 'Acme Vietnam' };

  assert.equal(await service.create(createDto), customer);
  assert.equal(await service.update(customer.id, updateDto), customer);
  assert.equal(await service.setStatus(customer.id, 'INACTIVE'), customer);
  assert.deepEqual(calls, [
    ['create', createDto],
    ['update', customer.id, updateDto],
    ['setStatus', customer.id, 'INACTIVE'],
  ]);
});
