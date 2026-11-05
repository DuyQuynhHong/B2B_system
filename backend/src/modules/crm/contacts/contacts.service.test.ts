import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { ContactsRepository } from './contacts.repository.js';
import { ContactsService } from './contacts.service.js';

const hasCode = (code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === 404 &&
  (error.getResponse() as { code?: string }).code === code;

test('contacts service checks customer before listing and creating contacts', async () => {
  const calls: unknown[][] = [];
  const contacts = [{ id: 'contact-1', customerId: 'customer-1', name: 'Jane' }];
  const repository = {
    customerExists: async (...args: unknown[]) => {
      calls.push(['customerExists', ...args]);

      return true;
    },
    findByCustomer: async (...args: unknown[]) => {
      calls.push(['findByCustomer', ...args]);

      return contacts;
    },
    create: async (...args: unknown[]) => {
      calls.push(['create', ...args]);

      return contacts[0];
    },
  } as unknown as ContactsRepository;
  const service = new ContactsService(repository);
  const dto = { name: 'Jane', isPrimary: true };

  assert.equal(await service.list('customer-1'), contacts);
  assert.equal(await service.create('customer-1', dto), contacts[0]);
  assert.deepEqual(calls, [
    ['customerExists', 'customer-1'],
    ['findByCustomer', 'customer-1'],
    ['customerExists', 'customer-1'],
    ['create', 'customer-1', dto],
  ]);
});

test('contacts service rejects list and create when customer does not exist', async () => {
  let downstreamCalls = 0;
  const repository = {
    customerExists: async () => false,
    findByCustomer: async () => {
      downstreamCalls++;
    },
    create: async () => {
      downstreamCalls++;
    },
  } as unknown as ContactsRepository;
  const service = new ContactsService(repository);

  await assert.rejects(service.list('missing'), hasCode('CUSTOMER_NOT_FOUND'));
  await assert.rejects(service.create('missing', { name: 'Jane' }), hasCode('CUSTOMER_NOT_FOUND'));
  assert.equal(downstreamCalls, 0);
});

test('contacts service updates and removes existing contacts', async () => {
  const contact = { id: 'contact-1', customerId: 'customer-1', name: 'Jane' };
  const repository = {
    update: async () => contact,
    remove: async () => true,
  } as unknown as ContactsRepository;
  const service = new ContactsService(repository);

  assert.equal(await service.update('customer-1', 'contact-1', { name: 'Jane' }), contact);
  assert.deepEqual(await service.remove('customer-1', 'contact-1'), {
    message: 'Customer contact deleted successfully',
  });
});

test('contacts service maps missing update and remove targets to CONTACT_NOT_FOUND', async () => {
  const repository = {
    update: async () => null,
    remove: async () => false,
  } as unknown as ContactsRepository;
  const service = new ContactsService(repository);

  await assert.rejects(
    service.update('customer-1', 'missing', { name: 'Jane' }),
    hasCode('CONTACT_NOT_FOUND'),
  );
  await assert.rejects(service.remove('customer-1', 'missing'), hasCode('CONTACT_NOT_FOUND'));
});
