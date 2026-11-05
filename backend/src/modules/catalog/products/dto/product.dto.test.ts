import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { CreateProductDto } from './create-product.dto.js';
import { UpdateProductDto } from './update-product.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validProduct = {
  code: 'SKU-001',
  name: 'Test product',
  categoryId: '11111111-1111-4111-8111-111111111111',
  unit: 'pcs',
  basePrice: '123.4500',
};

test('product price is a precise non-negative decimal string', async () => {
  const dto = (await pipe.transform(validProduct, {
    type: 'body',
    metatype: CreateProductDto,
  })) as CreateProductDto;

  assert.equal(dto.basePrice, '123.4500');

  for (const price of ['-1', '1.12345', '1234567890123456', 1.5]) {
    await assert.rejects(
      pipe.transform(
        { ...validProduct, basePrice: price },
        {
          type: 'body',
          metatype: CreateProductDto,
        },
      ),
    );
  }
});

test('unknown properties and null required update fields are rejected', async () => {
  await assert.rejects(
    pipe.transform(
      { ...validProduct, extra: true },
      {
        type: 'body',
        metatype: CreateProductDto,
      },
    ),
  );
  await assert.rejects(
    pipe.transform({ name: null }, { type: 'body', metatype: UpdateProductDto }),
  );
});
