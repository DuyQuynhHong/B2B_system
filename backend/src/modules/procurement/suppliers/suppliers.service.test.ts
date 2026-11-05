import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { entity_status } from '../../../../generated/prisma/enums.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { SuppliersService } from './suppliers.service.js';

const supplier = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'S-001',
  name: 'Acme',
  tax_code: null,
  email: null,
  phone: null,
  address: null,
  status: entity_status.ACTIVE,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  updated_at: new Date('2026-01-02T00:00:00.000Z'),
};
const prismaError = (code: string, target?: string) =>
  new Prisma.PrismaClientKnownRequestError('Database error', {
    code,
    clientVersion: '7.9.1',
    meta: target ? { target } : undefined,
  });
const hasCode = (expected: string) => (error: unknown) =>
  error instanceof HttpException && (error.getResponse() as { code?: string }).code === expected;

test('suppliers list applies search/status and returns stable pagination', async () => {
  let argsSeen: unknown;
  const prisma = {
    suppliers: {
      findMany: async (args: unknown) => {
        argsSeen = args;

        return [supplier];
      },
      count: async () => 21,
    },
  } as unknown as PrismaService;
  const result = await new SuppliersService(prisma).list({
    page: 2,
    limit: 10,
    keyword: 'Acme',
    status: entity_status.ACTIVE,
  });

  assert.deepEqual(result.meta, { page: 2, limit: 10, total: 21, totalPages: 3 });
  assert.equal(result.data[0]?.createdAt, '2026-01-01T00:00:00.000Z');
  assert.deepEqual((argsSeen as { where: unknown; skip: number; take: number }).where, {
    status: entity_status.ACTIVE,
    OR: [
      { code: { contains: 'Acme', mode: 'insensitive' } },
      { name: { contains: 'Acme', mode: 'insensitive' } },
    ],
  });
  assert.equal((argsSeen as { skip: number }).skip, 10);
});

test('supplier create and update map nullable fields without changing code', async () => {
  let createData: unknown;
  let updateData: unknown;
  const prisma = {
    suppliers: {
      create: async (args: { data: unknown }) => {
        createData = args.data;

        return supplier;
      },
      update: async (args: { data: unknown }) => {
        updateData = args.data;

        return supplier;
      },
    },
  } as unknown as PrismaService;
  const service = new SuppliersService(prisma);
  const created = await service.create({ code: 'S-001', name: 'Acme' });

  assert.equal(created.code, 'S-001');
  assert.deepEqual(createData, {
    code: 'S-001',
    name: 'Acme',
    tax_code: null,
    email: null,
    phone: null,
    address: null,
  });
  await service.update(supplier.id, { taxCode: null, address: 'Main street' });
  assert.deepEqual(updateData, { tax_code: null, address: 'Main street' });
});

test('supplier missing record and unique violations produce domain errors', async () => {
  const missing = new SuppliersService({
    suppliers: { findUnique: async () => null },
  } as unknown as PrismaService);

  await assert.rejects(missing.get(supplier.id), hasCode('SUPPLIER_NOT_FOUND'));

  for (const [target, expected] of [
    ['suppliers_code_ci_key', 'SUPPLIER_CODE_TAKEN'],
    ['suppliers_tax_code_key', 'SUPPLIER_TAX_CODE_TAKEN'],
  ] as const) {
    const service = new SuppliersService({
      suppliers: {
        create: async () => {
          throw prismaError('P2002', target);
        },
      },
    } as unknown as PrismaService);

    await assert.rejects(service.create({ code: 'S-001', name: 'Acme' }), hasCode(expected));
  }

  const status = new SuppliersService({
    suppliers: {
      update: async () => {
        throw prismaError('P2025');
      },
    },
  } as unknown as PrismaService);

  await assert.rejects(
    status.setStatus(supplier.id, entity_status.INACTIVE),
    hasCode('SUPPLIER_NOT_FOUND'),
  );
});
