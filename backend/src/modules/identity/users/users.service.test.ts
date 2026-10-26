import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PasswordService } from '../auth/password.service.js';
import { UsersService } from './users.service.js';

const passwordService = { hash: async () => 'test-hash' } as unknown as PasswordService;
const request = {
  username: 'alice', password: 'StrongPassword123', fullName: 'Alice',
  email: 'alice@example.test', role: 'SALES' as const,
};
const duplicate = (target: string) => new Prisma.PrismaClientKnownRequestError('Duplicate', {
  code: 'P2002', clientVersion: '7.9.1', meta: { target },
});
const hasConflict = (code: string) => (error: unknown) => error instanceof HttpException
  && error.getStatus() === 409 && (error.getResponse() as { code?: string }).code === code;

test('user create maps database unique races to 409 instead of 500', async () => {
  for (const [target, code] of [
    ['users_username_ci_key', 'USERNAME_EXISTS'],
    ['users_email_ci_key', 'EMAIL_EXISTS'],
    ['users_phone_key', 'PHONE_EXISTS'],
  ] as const) {
    const prisma = { users: {
      findFirst: async () => null,
      create: async () => { throw duplicate(target); },
    } } as unknown as PrismaService;
    await assert.rejects(new UsersService(prisma, passwordService).create(request), hasConflict(code));
  }
});

test('user update maps a concurrent deletion to 404', async () => {
  const existing = {
    id: 'user-id', username: 'alice', full_name: 'Alice', email: 'alice@example.test',
    phone: null, status: 'ACTIVE', role: 'SALES', created_at: new Date(), updated_at: new Date(),
  };
  const prisma = { users: {
    findUnique: async () => existing,
    update: async () => { throw new Prisma.PrismaClientKnownRequestError('Missing', {
      code: 'P2025', clientVersion: '7.9.1',
    }); },
  } } as unknown as PrismaService;
  await assert.rejects(new UsersService(prisma, passwordService).update(existing.id, { fullName: 'New name' }),
    (error) => error instanceof HttpException && error.getStatus() === 404);
});
