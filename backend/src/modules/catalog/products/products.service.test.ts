import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { entity_status } from '../../../../generated/prisma/enums.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { ProductsService } from './products.service.js';

const category = { id: 'cat-1', name: 'Hardware', description: null, status: entity_status.ACTIVE };
const product = {
  id: 'product-1',
  code: 'SKU-1',
  name: 'Bolt',
  category_id: category.id,
  product_categories: category,
  unit: 'pcs',
  base_price: new Prisma.Decimal('123.4500'),
  status: entity_status.ACTIVE,
  description: null,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  updated_at: new Date('2026-01-02T00:00:00.000Z'),
};
const createDto = {
  code: product.code,
  name: product.name,
  categoryId: '11111111-1111-4111-8111-111111111111',
  unit: product.unit,
  basePrice: '123.4500',
};
const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('Database error', {
    code,
    clientVersion: '7.9.1',
  });

function errorCode(error: unknown, code: string): boolean {
  return error instanceof HttpException && (error.getResponse() as { code: string }).code === code;
}

test('products list filters by category and returns string money', async () => {
  let argumentsSeen: unknown;
  const prisma = {
    products: {
      findMany: async (args: unknown) => {
        argumentsSeen = args;

        return [product];
      },
      count: async () => 1,
    },
  } as unknown as PrismaService;
  const result = await new ProductsService(prisma).list({
    page: 1,
    limit: 20,
    keyword: 'bolt',
    categoryId: category.id,
  });

  assert.equal(result.data[0]?.basePrice, '123.45');
  assert.deepEqual(result.data[0]?.category, category);
  assert.deepEqual(result.meta, { page: 1, limit: 20, total: 1, totalPages: 1 });
  assert.deepEqual((argumentsSeen as { where: unknown }).where, {
    category_id: category.id,
    OR: [
      { name: { contains: 'bolt', mode: 'insensitive' } },
      { code: { contains: 'bolt', mode: 'insensitive' } },
    ],
  });
});

test('products create uses the decimal string and maps the related category', async () => {
  let dataSeen: unknown;
  const prisma = {
    product_categories: { findUnique: async () => ({ id: category.id }) },
    products: {
      create: async (args: { data: unknown }) => {
        dataSeen = args.data;

        return product;
      },
    },
  } as unknown as PrismaService;
  const result = await new ProductsService(prisma).create(createDto);

  assert.equal((dataSeen as { base_price: string }).base_price, '123.4500');
  assert.equal(result.code, 'SKU-1');
  assert.equal(result.createdAt, '2026-01-01T00:00:00.000Z');
});

test('products reject a missing category before insert', async () => {
  const prisma = {
    product_categories: { findUnique: async () => null },
    products: {
      create: async () => {
        throw new Error('Unexpected insert');
      },
    },
  } as unknown as PrismaService;

  await assert.rejects(new ProductsService(prisma).create(createDto), (error) =>
    errorCode(error, 'CATEGORY_NOT_FOUND'),
  );
});

test('products map duplicate code and missing product to domain errors', async () => {
  const prisma = {
    product_categories: { findUnique: async () => ({ id: category.id }) },
    products: {
      create: async () => {
        throw knownError('P2002');
      },
      findUnique: async () => null,
    },
  } as unknown as PrismaService;
  const service = new ProductsService(prisma);

  await assert.rejects(service.create(createDto), (error) =>
    errorCode(error, 'PRODUCT_CODE_TAKEN'),
  );
  await assert.rejects(service.get('missing'), (error) => errorCode(error, 'PRODUCT_NOT_FOUND'));
});

test('products update preserves supplied decimal and nullable description', async () => {
  let dataSeen: unknown;
  const prisma = {
    product_categories: { findUnique: async () => ({ id: category.id }) },
    products: {
      update: async (args: { data: unknown }) => {
        dataSeen = args.data;

        return { ...product, description: null };
      },
    },
  } as unknown as PrismaService;
  const service = new ProductsService(prisma);
  const result = await service.update(product.id, {
    categoryId: createDto.categoryId,
    basePrice: '0.0001',
    description: null,
  });

  assert.deepEqual(dataSeen, {
    category_id: createDto.categoryId,
    base_price: '0.0001',
    description: null,
  });
  assert.equal(result.description, null);
});

test('products status change returns the new status', async () => {
  const prisma = {
    products: { update: async () => ({ ...product, status: entity_status.INACTIVE }) },
  } as unknown as PrismaService;
  const result = await new ProductsService(prisma).setStatus(product.id, entity_status.INACTIVE);

  assert.equal(result.status, entity_status.INACTIVE);
});
