import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const contactErrors = {
  CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found'],
  CONTACT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer contact not found'],
  CONTACT_CONFLICT: [HttpStatus.CONFLICT, 'Customer contact already exists'],
  CONTACT_IN_USE: [HttpStatus.CONFLICT, 'Customer contact is referenced by another record'],
  POSITION_NOT_FOUND: [HttpStatus.BAD_REQUEST, 'Position not found'],
} as const;

export const contactError = (code: keyof typeof contactErrors) => {
  const [status, message] = contactErrors[code];
  return httpError(status, code, message);
};
