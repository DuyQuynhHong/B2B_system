import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const addressErrors = {
  CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found'],
  ADDRESS_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer address not found'],
  ADDRESS_CONFLICT: [HttpStatus.CONFLICT, 'Customer address already exists'],
  ADDRESS_IN_USE: [HttpStatus.CONFLICT, 'Customer address is referenced by another record'],
} as const;

export const addressError = (code: keyof typeof addressErrors) => {
  const [status, message] = addressErrors[code];
  return httpError(status, code, message);
};
