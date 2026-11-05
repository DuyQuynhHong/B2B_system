import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { PrismaService } from '../database/prisma.service.js';

test('liveness does not query the database', () => {
  const prisma = {
    $queryRaw: () => {
      throw new Error('Unexpected query');
    },
  } as unknown as PrismaService;
  const controller = new HealthController(prisma);

  assert.deepEqual(controller.live(), { status: 'ok' });
});

test('readiness queries the database', async () => {
  let called = false;
  const prisma = {
    $queryRaw: async () => {
      called = true;

      return [{ '?column?': 1 }];
    },
  } as unknown as PrismaService;
  const controller = new HealthController(prisma);

  assert.deepEqual(await controller.ready(), { status: 'ready' });
  assert.equal(called, true);
});

test('readiness reports database unavailability without exposing database errors', async () => {
  const prisma = {
    $queryRaw: async () => {
      throw new Error('private connection details');
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new HealthController(prisma).ready(),
    (error) =>
      error instanceof HttpException &&
      error.getStatus() === 503 &&
      JSON.stringify(error.getResponse()) ===
        JSON.stringify({ code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable' }),
  );
});
