import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { ProductListQueryDto } from '../../products/dto/product-list-query.dto.js';
import { CatalogListQueryDto } from './catalog-list-query.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

test('page query converts explicit numbers and keeps defaults', async () => {
  const query = (await pipe.transform(
    { page: '2', keyword: '  bolt  ' },
    {
      type: 'query',
      metatype: CatalogListQueryDto,
    },
  )) as CatalogListQueryDto;

  assert.equal(query.page, 2);
  assert.equal(query.limit, 20);
  assert.equal(query.keyword, 'bolt');
});

test('page and product filters reject invalid values', async () => {
  await assert.rejects(
    pipe.transform({ limit: '101' }, { type: 'query', metatype: CatalogListQueryDto }),
  );
  await assert.rejects(
    pipe.transform({ categoryId: 'not-a-uuid' }, { type: 'query', metatype: ProductListQueryDto }),
  );
});
