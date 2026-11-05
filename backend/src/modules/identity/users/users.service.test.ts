import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PasswordService } from '../auth/password.service.js';
import { UsersService } from './users.service.js';

const passwordService = { hash: async () => 'test-hash' } as unknown as PasswordService;
const request = {
  username: 'alice',
  password: 'StrongPassword123',
  fullName: 'Alice',
  email: 'alice@example.test',
  role: 'SALES' as const,
};
const duplicate = (target: string) =>
  new Prisma.PrismaClientKnownRequestError('Duplicate', {
    code: 'P2002',
    clientVersion: '7.9.1',
    meta: { target },
  });
const hasConflict = (code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === 409 &&
  (error.getResponse() as { code?: string }).code === code;

test('user create maps database unique races to 409 instead of 500', async () => {
  for (const [target, code] of [
    ['users_username_ci_key', 'USERNAME_EXISTS'],
    ['users_email_ci_key', 'EMAIL_EXISTS'],
    ['users_phone_key', 'PHONE_EXISTS'],
  ] as const) {
    const prisma = {
      users: {
        findFirst: async () => null,
        create: async () => {
          throw duplicate(target);
        },
      },
    } as unknown as PrismaService;

    await assert.rejects(
      new UsersService(prisma, passwordService).create(request),
      hasConflict(code),
    );
  }
});

test('user update maps a concurrent deletion to 404', async () => {
  const existing = {
    id: 'user-id',
    username: 'alice',
    full_name: 'Alice',
    email: 'alice@example.test',
    phone: null,
    status: 'ACTIVE',
    role: 'SALES',
    created_at: new Date(),
    updated_at: new Date(),
  };
  const prisma = {
    users: {
      findUnique: async () => existing,
      update: async () => {
        throw new Prisma.PrismaClientKnownRequestError('Missing', {
          code: 'P2025',
          clientVersion: '7.9.1',
        });
      },
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new UsersService(prisma, passwordService).update(existing.id, { fullName: 'New name' }),
    (error) => error instanceof HttpException && error.getStatus() === 404,
  );
});

test('duplicate identity messages name the actual field including case-insensitive usernames', async () => {
  for (const [dto, duplicateRow, code, message] of [
    [
      request,
      { username: 'ALICE', email: 'other@example.test' },
      'USERNAME_EXISTS',
      'Username already exists',
    ],
    [
      request,
      { username: 'other', email: 'ALICE@example.test' },
      'EMAIL_EXISTS',
      'Email address already exists',
    ],
    [
      { ...request, phone: '0912345678' },
      { username: 'other', email: 'other@example.test', phone: '0912345678' },
      'PHONE_EXISTS',
      'Phone number already exists',
    ],
  ] as const) {
    const prisma = {
      users: {
        findFirst: async ({ where }: { where: { OR: unknown[] } }) => {
          assert.deepEqual(where.OR[0], { username: { equals: 'alice', mode: 'insensitive' } });

          return duplicateRow;
        },
      },
    } as unknown as PrismaService;

    await assert.rejects(
      new UsersService(prisma, passwordService).create(dto),
      (error) =>
        error instanceof HttpException &&
        error.getStatus() === 409 &&
        JSON.stringify(error.getResponse()) === JSON.stringify({ code, message }),
    );
  }
});

test('account status prevents self-disable with an uppercase UUID and translates a deletion race', async () => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const actor = {
    id,
    username: 'alice',
    role: 'ADMIN',
    sessionId: 'session',
    accessTokenId: 'access',
  };
  const service = new UsersService({} as PrismaService, passwordService);

  await assert.rejects(
    service.updateStatus(id.toUpperCase(), { status: 'LOCKED' }, actor),
    (error) => error instanceof HttpException && error.getStatus() === 400,
  );
  const prisma = {
    users: { findUnique: async () => ({ id }) },
    $transaction: async () => {
      throw new Prisma.PrismaClientKnownRequestError('Missing', {
        code: 'P2025',
        clientVersion: '7.9.1',
      });
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new UsersService(prisma, passwordService).updateStatus('other', { status: 'ACTIVE' }, actor),
    (error) => error instanceof HttpException && error.getStatus() === 404,
  );
});

test('user errors recognize driver-adapter metadata and preserve unexpected exceptions', async () => {
  const error = new Prisma.PrismaClientKnownRequestError('duplicate', {
    code: 'P2002',
    clientVersion: '7.9.1',
    meta: { driverAdapterError: { cause: { constraint: { fields: ['email'] } } } },
  });
  const prisma = {
    users: {
      findFirst: async () => null,
      create: async () => {
        throw error;
      },
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new UsersService(prisma, passwordService).create(request),
    hasConflict('EMAIL_EXISTS'),
  );
  const unexpected = Object.assign(new Error('unexpected'), { code: 'P2002' });
  const failing = {
    users: {
      findFirst: async () => null,
      create: async () => {
        throw unexpected;
      },
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new UsersService(failing, passwordService).create(request),
    (error) => error === unexpected,
  );
});
