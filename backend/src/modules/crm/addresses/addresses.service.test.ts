import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { AddressesRepository } from './addresses.repository.js';
import { AddressesService } from './addresses.service.js';

const hasCode = (code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === 404 &&
  (error.getResponse() as { code?: string }).code === code;

test('addresses service checks customer before listing and creating addresses', async () => {
  const calls: unknown[][] = [];
  const addresses = [{ id: 'address-1', customerId: 'customer-1', address: '1 Main St' }];
  const repository = {
    customerExists: async (...args: unknown[]) => {
      calls.push(['customerExists', ...args]);

      return true;
    },
    findByCustomer: async (...args: unknown[]) => {
      calls.push(['findByCustomer', ...args]);

      return addresses;
    },
    create: async (...args: unknown[]) => {
      calls.push(['create', ...args]);

      return addresses[0];
    },
  } as unknown as AddressesRepository;
  const service = new AddressesService(repository);
  const dto = { address: '1 Main St', isDefault: true };

  assert.equal(await service.list('customer-1'), addresses);
  assert.equal(await service.create('customer-1', dto), addresses[0]);
  assert.deepEqual(calls, [
    ['customerExists', 'customer-1'],
    ['findByCustomer', 'customer-1'],
    ['customerExists', 'customer-1'],
    ['create', 'customer-1', dto],
  ]);
});

test('addresses service rejects list and create when customer does not exist', async () => {
  let downstreamCalls = 0;
  const repository = {
    customerExists: async () => false,
    findByCustomer: async () => {
      downstreamCalls++;
    },
    create: async () => {
      downstreamCalls++;
    },
  } as unknown as AddressesRepository;
  const service = new AddressesService(repository);

  await assert.rejects(service.list('missing'), hasCode('CUSTOMER_NOT_FOUND'));
  await assert.rejects(
    service.create('missing', { address: '1 Main St' }),
    hasCode('CUSTOMER_NOT_FOUND'),
  );
  assert.equal(downstreamCalls, 0);
});

test('addresses service updates and removes existing addresses', async () => {
  const address = { id: 'address-1', customerId: 'customer-1', address: '1 Main St' };
  const repository = {
    update: async () => address,
    remove: async () => true,
  } as unknown as AddressesRepository;
  const service = new AddressesService(repository);

  assert.equal(await service.update('customer-1', 'address-1', { province: 'Hanoi' }), address);
  assert.deepEqual(await service.remove('customer-1', 'address-1'), {
    message: 'Customer address deleted successfully',
  });
});

test('addresses service maps missing update and remove targets to ADDRESS_NOT_FOUND', async () => {
  const repository = {
    update: async () => null,
    remove: async () => false,
  } as unknown as AddressesRepository;
  const service = new AddressesService(repository);

  await assert.rejects(
    service.update('customer-1', 'missing', { province: 'Hanoi' }),
    hasCode('ADDRESS_NOT_FOUND'),
  );
  await assert.rejects(service.remove('customer-1', 'missing'), hasCode('ADDRESS_NOT_FOUND'));
});
