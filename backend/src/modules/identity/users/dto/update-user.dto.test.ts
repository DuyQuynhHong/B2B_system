import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { UpdateUserDto } from './update-user.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const body = (value: unknown) => pipe.transform(value, { type: 'body', metatype: UpdateUserDto });

test('user update accepts omitted fields and nullable phone', async () => {
  assert.deepEqual(await body({}), new UpdateUserDto());
  assert.deepEqual(
    await body({ phone: null }),
    Object.assign(new UpdateUserDto(), { phone: null }),
  );
});

test('user update rejects null for non-nullable fields', async () => {
  for (const field of ['fullName', 'email', 'role']) {
    await assert.rejects(body({ [field]: null }));
  }
});
