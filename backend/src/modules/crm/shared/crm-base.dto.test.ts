import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CreateAddressDto,
  CreateContactDto,
  UpdateAddressDto,
  UpdateContactDto,
  UpdateCustomerDto,
  UpdateCustomerGroupDto,
} from './crm-base.dto.js';

test('CRM updates reject null required fields while permitting omission and clearing nullable fields', async () => {
  for (const [Dto, fields] of [
    [UpdateCustomerDto, ['name']],
    [UpdateCustomerGroupDto, ['name']],
    [UpdateContactDto, ['name', 'isPrimary']],
    [UpdateAddressDto, ['address', 'isDefault']],
  ] as const) {
    assert.equal((await validate(plainToInstance<object, object>(Dto, {}))).length, 0);

    for (const field of fields) {
      assert.ok(
        (await validate(plainToInstance<object, object>(Dto, { [field]: null }))).some(
          (error) => error.property === field,
        ),
      );
    }
  }

  assert.equal(
    (
      await validate(
        plainToInstance(UpdateCustomerDto, { customerGroupId: null, taxCode: null, email: null }),
      )
    ).length,
    0,
  );
  assert.equal(
    (await validate(plainToInstance(UpdateContactDto, { positionId: null, phone: null }))).length,
    0,
  );
  assert.equal((await validate(plainToInstance(UpdateAddressDto, { province: null }))).length, 0);
});

test('CRM optional booleans reject explicit null even on creation', async () => {
  assert.ok(
    (await validate(plainToInstance(CreateContactDto, { name: 'Contact', isPrimary: null }))).some(
      (error) => error.property === 'isPrimary',
    ),
  );
  assert.ok(
    (
      await validate(plainToInstance(CreateAddressDto, { address: 'Address', isDefault: null }))
    ).some((error) => error.property === 'isDefault'),
  );
});
