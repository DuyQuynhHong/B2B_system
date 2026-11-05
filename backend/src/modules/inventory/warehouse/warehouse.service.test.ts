import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma, type warehouses } from '../../../../generated/prisma/client.js';
import { entity_status } from '../../../../generated/prisma/enums.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { WarehouseService } from './warehouse.service.js';

const warehouse: warehouses = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'WH-001',
  name: 'Main warehouse',
  address: 'Real address',
  status: entity_status.ACTIVE,
};
const hasError = (status: number, code: string) => (error: unknown) =>
  error instanceof HttpException &&
  error.getStatus() === status &&
  (error.getResponse() as { code: string }).code === code;

function fixture(rows: (typeof warehouse)[]) {
  const tx = {
    warehouses: {
      count: async () => rows.length,
      findMany: async (args: { where?: { status: string }; take: number }) =>
        rows.filter((row) => !args.where || row.status === args.where.status).slice(0, args.take),
      update: async ({ where, data }: { where: { id: string }; data: object }) => ({
        ...rows.find((row) => row.id === where.id)!,
        ...data,
      }),
    },
  };
  const prisma = {
    ...tx,
    $transaction: async (callback: (client: typeof tx) => unknown, options: unknown) => {
      assert.deepEqual(options, { isolationLevel: 'Serializable' });

      return callback(tx);
    },
  } as unknown as PrismaService;

  return new WarehouseService(prisma);
}

test('warehouse resolves the sole active row even when inactive history exists', async () => {
  const service = fixture([{ ...warehouse, id: 'old', status: entity_status.INACTIVE }, warehouse]);

  assert.deepEqual(await service.get(), warehouse);
  assert.deepEqual(await service.getActive(), warehouse);
});

test('warehouse rejects missing and ambiguous configurations instead of selecting an arbitrary row', async () => {
  await assert.rejects(fixture([]).get(), hasError(503, 'WAREHOUSE_NOT_CONFIGURED'));
  await assert.rejects(
    fixture([warehouse, { ...warehouse, id: 'other' }]).get(),
    hasError(409, 'WAREHOUSE_AMBIGUOUS'),
  );
  const inactive = { ...warehouse, status: entity_status.INACTIVE };

  await assert.rejects(
    fixture([inactive, { ...inactive, id: 'other' }]).get(),
    hasError(409, 'WAREHOUSE_AMBIGUOUS'),
  );
});

test('sole inactive warehouse remains configurable but cannot be used for stock operations', async () => {
  const inactive = { ...warehouse, status: entity_status.INACTIVE };
  const service = fixture([inactive]);

  assert.deepEqual(await service.get(), inactive);
  await assert.rejects(service.getActive(), hasError(409, 'WAREHOUSE_INACTIVE'));
  assert.deepEqual(await service.update({ status: entity_status.ACTIVE }), warehouse);
});

test('warehouse update preserves omitted fields and uses the caller transaction for selection', async () => {
  assert.deepEqual(await fixture([warehouse]).update({ name: 'New name' }), {
    ...warehouse,
    name: 'New name',
  });
});

test('deactivation cannot leave multiple inactive warehouses with no way to reactivate through the API', async () => {
  await assert.rejects(
    fixture([warehouse, { ...warehouse, id: 'history', status: entity_status.INACTIVE }]).update({
      status: entity_status.INACTIVE,
    }),
    hasError(409, 'WAREHOUSE_AMBIGUOUS'),
  );
  assert.equal(
    (await fixture([warehouse]).update({ status: entity_status.INACTIVE })).status,
    entity_status.INACTIVE,
  );
});

test('warehouse update maps duplicate code, deleted row and concurrent changes to actionable HTTP errors', async () => {
  for (const [code, status, expected] of [
    ['P2002', 409, 'WAREHOUSE_CODE_TAKEN'],
    ['P2025', 404, 'WAREHOUSE_NOT_FOUND'],
    ['P2034', 409, 'WAREHOUSE_CONFIGURATION_CHANGED'],
  ] as const) {
    const prisma = {
      $transaction: async () => {
        throw new Prisma.PrismaClientKnownRequestError('Database error', {
          code,
          clientVersion: '7.9.1',
        });
      },
    } as unknown as PrismaService;

    await assert.rejects(
      new WarehouseService(prisma).update({ code: 'WH-002' }),
      hasError(status, expected),
    );
  }
});
