import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const addressErrors = {
  CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found'],
  ADDRESS_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer address not found'],
  ADDRESS_CONFLICT: [
    HttpStatus.CONFLICT,
    'Customer address conflicts with an existing record; reload and retry',
  ],
  ADDRESS_CONCURRENT_MODIFICATION: [
    HttpStatus.CONFLICT,
    'Customer address changed concurrently; reload and retry',
  ],
} as const;

export const addressError = (code: keyof typeof addressErrors) => {
  const [status, message] = addressErrors[code];

  return httpError(status, code, message);
};
