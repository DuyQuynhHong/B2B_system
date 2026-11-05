import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { entity_status } from '../../../../generated/prisma/enums.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { ProductCategoriesService } from './categories.service.js';

const category = { id: 'cat-1', name: 'Hardware', description: null, status: entity_status.ACTIVE };
const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('Database error', {
    code,
    clientVersion: '7.9.1',
  });

function errorCode(error: unknown, code: string): boolean {
  return error instanceof HttpException && (error.getResponse() as { code: string }).code === code;
}

test('categories list applies filters and returns top-level pagination data', async () => {
  let argumentsSeen: unknown;
  const prisma = {
    product_categories: {
      findMany: async (args: unknown) => {
        argumentsSeen = args;

        return [category];
      },
      count: async () => 21,
    },
  } as unknown as PrismaService;
  const result = await new ProductCategoriesService(prisma).list({
    page: 2,
    limit: 10,
    keyword: 'hard',
    status: entity_status.ACTIVE,
  });

  assert.deepEqual(result.meta, { page: 2, limit: 10, total: 21, totalPages: 3 });
  assert.deepEqual(result.data, [category]);
  assert.deepEqual(argumentsSeen, {
    where: { status: entity_status.ACTIVE, name: { contains: 'hard', mode: 'insensitive' } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    skip: 10,
    take: 10,
  });
});

test('categories create maps duplicate name to a conflict', async () => {
  const prisma = {
    product_categories: {
      create: async () => {
        throw knownError('P2002');
      },
    },
  } as unknown as PrismaService;

  await assert.rejects(new ProductCategoriesService(prisma).create({ name: 'Hardware' }), (error) =>
    errorCode(error, 'CATEGORY_NAME_TAKEN'),
  );
});

test('categories update maps a missing id to not found', async () => {
  const prisma = {
    product_categories: {
      update: async () => {
        throw knownError('P2025');
      },
    },
  } as unknown as PrismaService;

  await assert.rejects(
    new ProductCategoriesService(prisma).update('missing', { name: 'New name' }),
    (error) => errorCode(error, 'CATEGORY_NOT_FOUND'),
  );
});

test('categories status update returns the changed category', async () => {
  const prisma = {
    product_categories: { update: async () => ({ ...category, status: entity_status.INACTIVE }) },
  } as unknown as PrismaService;
  const result = await new ProductCategoriesService(prisma).setStatus(
    category.id,
    entity_status.INACTIVE,
  );

  assert.equal(result.status, entity_status.INACTIVE);
});

test('categories update can clear a nullable description', async () => {
  let dataSeen: unknown;
  const prisma = {
    product_categories: {
      update: async (args: { data: unknown }) => {
        dataSeen = args.data;

        return category;
      },
    },
  } as unknown as PrismaService;

  await new ProductCategoriesService(prisma).update(category.id, { description: null });
  assert.deepEqual(dataSeen, { description: null });
});
