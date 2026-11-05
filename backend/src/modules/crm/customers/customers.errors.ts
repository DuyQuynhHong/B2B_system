import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const customerErrors = {
  CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found'],
  CUSTOMER_CONFLICT: [HttpStatus.CONFLICT, 'Customer code or tax code already exists'],
  CUSTOMER_RECEIVABLES_UNAVAILABLE: [
    HttpStatus.SERVICE_UNAVAILABLE,
    'Customer receivables are not available yet',
  ],
  CUSTOMER_GROUP_NOT_FOUND: [HttpStatus.BAD_REQUEST, 'Customer group not found'],
} as const;

export const customerError = (code: keyof typeof customerErrors) => {
  const [status, message] = customerErrors[code];

  return httpError(status, code, message);
};
