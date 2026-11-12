import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { ContactsRepository } from '../contacts/contacts.repository.js';
import { AddressesRepository } from '../addresses/addresses.repository.js';
import { CustomersRepository } from '../customers/customers.repository.js';
import { CustomersService } from '../customers/customers.service.js';

const hasError = (status: number, code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === status &&
  (error.getResponse() as { code: string }).code === code;

test('CRM distinguishes contact foreign keys and concurrent modifications', async () => {
  for (const [constraint, status, code] of [
    ['customer_contacts_customer_id_fkey', 404, 'CUSTOMER_NOT_FOUND'],
    ['customer_contacts_position_id_fkey', 400, 'POSITION_NOT_FOUND'],
    ['unknown', 409, 'CONTACT_REFERENCE_CHANGED'],
  ] as const) {
    const error = new Prisma.PrismaClientKnownRequestError('FK', {
      code: 'P2003',
      clientVersion: '7.9.1',
      meta: { driverAdapterError: { cause: { constraint: { index: constraint } } } },
    });
    const prisma = {
      $transaction: async () => {
        throw error;
      },
    } as unknown as PrismaService;

    await assert.rejects(
      new ContactsRepository(prisma).create('customer', { name: 'Contact' }),
      hasError(status, code),
    );
  }

  const prisma = {
    $transaction: async () => {
      throw new Prisma.PrismaClientKnownRequestError('Conflict', {
        code: 'P2034',
        clientVersion: '7.9.1',
      });
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new ContactsRepository(prisma).create('customer', { name: 'Contact' }),
    hasError(409, 'CONTACT_CONCURRENT_MODIFICATION'),
  );
  await assert.rejects(
    new AddressesRepository(prisma).create('customer', { address: 'Address' }),
    hasError(409, 'ADDRESS_CONCURRENT_MODIFICATION'),
  );
});

test('contact and address updates exclude rows soft deleted after the initial lookup', async () => {
  for (const table of ['customer_contacts', 'customer_addresses'] as const) {
    const tx = {
      [table]: {
        findFirst: async () => ({ id: 'id' }),
        update: async ({ where }: { where: unknown }) => {
          assert.deepEqual(where, { id: 'id', customer_id: 'customer', deleted_at: null });

          throw new Prisma.PrismaClientKnownRequestError('Deleted concurrently', {
            code: 'P2025',
            clientVersion: '7.9.1',
          });
        },
      },
    };
    const prisma = {
      $transaction: async (callback: (client: typeof tx) => unknown) => callback(tx),
    } as unknown as PrismaService;
    const repository =
      table === 'customer_contacts'
        ? new ContactsRepository(prisma)
        : new AddressesRepository(prisma);

    await assert.rejects(
      repository.update('customer', 'id', {}),
      hasError(404, table === 'customer_contacts' ? 'CONTACT_NOT_FOUND' : 'ADDRESS_NOT_FOUND'),
    );
  }
});

test('customer receivables return exact zero without issued invoices and 404 for a missing customer', async () => {
  for (const exists of [true, false]) {
    const tx = {
      customers: { findUnique: async () => (exists ? { id: 'customer' } : null) },
      invoices: { findMany: async () => [] },
    };
    const prisma = {
      $transaction: async (callback: (client: typeof tx) => unknown) => callback(tx),
    } as unknown as PrismaService;
    const service = new CustomersService(new CustomersRepository(prisma));

    if (exists) {
      assert.deepEqual(await service.receivables('customer'), {
        customerId: 'customer',
        issuedAmount: '0.0000',
        paidAmount: '0.0000',
        outstandingAmount: '0.0000',
        overdueAmount: '0.0000',
        invoices: [],
      });
    } else {
      await assert.rejects(service.receivables('customer'), hasError(404, 'CUSTOMER_NOT_FOUND'));
    }
  }
});
