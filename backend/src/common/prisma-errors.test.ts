import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '../../generated/prisma/client.js';
import {
  isPrismaError,
  isPrismaTransactionConflict,
  prismaErrorConstraint,
} from './prisma-errors.js';

test('Prisma recognition does not mask unexpected objects with a code property', () => {
  assert.equal(
    isPrismaError(Object.assign(new Error('unexpected'), { code: 'P2002' }), 'P2002'),
    false,
  );
  const error = new Prisma.PrismaClientKnownRequestError('duplicate', {
    code: 'P2002',
    clientVersion: '7.9.1',
  });

  assert.equal(isPrismaError(error, 'P2002'), true);
  assert.equal(isPrismaError(error, 'P2025'), false);
});

test('transaction conflicts include raw-query serialization and deadlock errors without masking unrelated SQL failures', () => {
  const known = (code: string, meta?: Record<string, unknown>) =>
    new Prisma.PrismaClientKnownRequestError('Database error', {
      code,
      clientVersion: '7.9.1',
      meta,
    });

  assert.equal(isPrismaTransactionConflict(known('P2034')), true);

  for (const originalCode of ['40001', '40P01']) {
    assert.equal(
      isPrismaTransactionConflict(
        known('P2010', { driverAdapterError: { cause: { originalCode } } }),
      ),
      true,
    );
    assert.equal(isPrismaTransactionConflict(known('P2010', { code: originalCode })), true);
  }

  assert.equal(
    isPrismaTransactionConflict(
      known('P2010', { driverAdapterError: { cause: { originalCode: '23503' } } }),
    ),
    false,
  );
  assert.equal(
    isPrismaTransactionConflict(Object.assign(new Error('unknown'), { code: 'P2034' })),
    false,
  );
});

test('constraint names support Prisma metadata and PostgreSQL adapter metadata', () => {
  for (const meta of [
    { target: ['email'] },
    { target: 'users_email_ci_key' },
    { field_name: 'users_email_ci_key' },
    { driverAdapterError: { cause: { constraint: { fields: ['email'] } } } },
    { driverAdapterError: { cause: { constraint: { index: 'users_email_ci_key' } } } },
  ]) {
    const error = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: '7.9.1',
      meta,
    });

    assert.match(prismaErrorConstraint(error), /email/);
  }
});
