import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { UpdateWarehouseDto } from './update-warehouse.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const validate = (value: unknown) =>
  pipe.transform(value, { type: 'body', metatype: UpdateWarehouseDto });

test('warehouse patch trims strings and permits partial configuration updates', async () => {
  const dto = await validate({
    code: ' WH-001 ',
    name: ' Main ',
    address: ' Actual address ',
    status: 'INACTIVE',
  });

  assert.deepEqual(
    { ...dto },
    { code: 'WH-001', name: 'Main', address: 'Actual address', status: 'INACTIVE' },
  );
  assert.deepEqual({ ...(await validate({ name: 'Renamed' })) }, { name: 'Renamed' });
});

test('warehouse patch rejects null, blank strings, overflow, invalid status and undeclared fields', async () => {
  for (const field of ['code', 'name', 'address', 'status']) {
    await assert.rejects(validate({ [field]: null }));
  }

  for (const field of ['code', 'name', 'address']) {
    await assert.rejects(validate({ [field]: '   ' }));
  }

  for (const value of [
    { code: 'x'.repeat(31) },
    { name: 'x'.repeat(151) },
    { status: 'DRAFT' },
    { id: 'client-id' },
    { warehouseId: 'client-id' },
  ]) {
    await assert.rejects(validate(value));
  }
});
