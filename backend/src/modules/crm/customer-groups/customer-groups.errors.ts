import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const customerGroupErrors = {
  CUSTOMER_GROUP_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer group not found'],
  CUSTOMER_GROUP_CONFLICT: [HttpStatus.CONFLICT, 'Customer group already exists'],
  CUSTOMER_GROUP_IN_USE: [HttpStatus.CONFLICT, 'Customer group is referenced by another record'],
} as const;

export const customerGroupError = (code: keyof typeof customerGroupErrors) => {
  const [status, message] = customerGroupErrors[code];
  return httpError(status, code, message);
};
