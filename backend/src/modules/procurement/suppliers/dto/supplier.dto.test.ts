import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { CreateSupplierDto } from './create-supplier.dto.js';
import { ListSuppliersQueryDto } from './list-suppliers-query.dto.js';
import { SupplierStatusDto } from './supplier-status.dto.js';
import { UpdateSupplierDto } from './update-supplier.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validate = (metatype: new () => object, value: unknown, type: 'body' | 'query' = 'body') =>
  pipe.transform(value, { type, metatype });

test('supplier query trims keyword and validates page, limit and status', async () => {
  const query = (await validate(
    ListSuppliersQueryDto,
    { page: '2', keyword: '  bolt  ' },
    'query',
  )) as ListSuppliersQueryDto;

  assert.equal(query.page, 2);
  assert.equal(query.limit, 20);
  assert.equal(query.keyword, 'bolt');
  await assert.rejects(validate(ListSuppliersQueryDto, { limit: '101' }, 'query'));
  await assert.rejects(validate(ListSuppliersQueryDto, { status: 'DRAFT' }, 'query'));
});

test('supplier create validates required fields and rejects unknown fields', async () => {
  const created = (await validate(CreateSupplierDto, {
    code: '  S-001  ',
    name: '  Supplier  ',
    taxCode: null,
  })) as CreateSupplierDto;

  assert.equal(created.code, 'S-001');
  assert.equal(created.name, 'Supplier');
  assert.equal(created.taxCode, null);
  await assert.rejects(validate(CreateSupplierDto, { code: 'S-001', name: '  ' }));
  await assert.rejects(
    validate(CreateSupplierDto, { code: 'S-001', name: 'Supplier', email: 'invalid' }),
  );
  await assert.rejects(
    validate(CreateSupplierDto, { code: 'S-001', name: 'Supplier', extra: true }),
  );
});

test('supplier update permits clearing nullable fields but not null name', async () => {
  const updated = (await validate(UpdateSupplierDto, {
    taxCode: null,
    email: null,
  })) as UpdateSupplierDto;

  assert.equal(updated.taxCode, null);
  assert.equal(updated.email, null);
  await assert.rejects(validate(UpdateSupplierDto, { name: null }));
  await assert.rejects(validate(UpdateSupplierDto, { phone: '  ' }));
});

test('supplier status accepts only entity status values', async () => {
  await validate(SupplierStatusDto, { status: 'INACTIVE' });
  await assert.rejects(validate(SupplierStatusDto, { status: 'DRAFT' }));
});
