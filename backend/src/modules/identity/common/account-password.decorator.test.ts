import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { ChangePasswordDto } from '../auth/dto/change-password.dto.js';
import { ResetPasswordDto } from '../auth/dto/reset-password.dto.js';

test('account creation and password changes share complete password requirement messages', async () => {
  for (const [Dto, field] of [
    [CreateUserDto, 'password'],
    [ChangePasswordDto, 'newPassword'],
    [ResetPasswordDto, 'newPassword'],
  ] as const) {
    const invalid = await validate(
      plainToInstance<object, object>(Dto, { [field]: 'aaaaaaaaaaaa' }),
    );

    assert.equal(
      invalid.find((error) => error.property === field)?.constraints?.matches,
      `${field} must contain a lowercase letter, an uppercase letter and a number`,
    );
    const valid = await validate(
      plainToInstance<object, object>(Dto, { [field]: 'StrongPassword123' }),
    );

    assert.equal(
      valid.some((error) => error.property === field),
      false,
    );
  }
});
