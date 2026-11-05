import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const userErrors = {
  USER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'User not found'],
  USERNAME_EXISTS: [HttpStatus.CONFLICT, 'Username already exists'],
  EMAIL_EXISTS: [HttpStatus.CONFLICT, 'Email address already exists'],
  PHONE_EXISTS: [HttpStatus.CONFLICT, 'Phone number already exists'],
  USER_IDENTITY_EXISTS: [
    HttpStatus.CONFLICT,
    'Username, email address or phone number already exists',
  ],
  CANNOT_DISABLE_SELF: [HttpStatus.BAD_REQUEST, 'You cannot disable your own account'],
} as const;

export function userError(code: keyof typeof userErrors) {
  const [status, message] = userErrors[code];

  return httpError(status, code, message);
}
