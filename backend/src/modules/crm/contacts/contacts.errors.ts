import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const contactErrors = {
  CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found'],
  CONTACT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer contact not found'],
  CONTACT_CONFLICT: [
    HttpStatus.CONFLICT,
    'Customer contact conflicts with an existing record; reload and retry',
  ],
  CONTACT_CONCURRENT_MODIFICATION: [
    HttpStatus.CONFLICT,
    'Customer contact changed concurrently; reload and retry',
  ],
  CONTACT_REFERENCE_CHANGED: [
    HttpStatus.CONFLICT,
    'Customer or position changed; reload and retry',
  ],
  POSITION_NOT_FOUND: [HttpStatus.BAD_REQUEST, 'Position not found'],
} as const;

export const contactError = (code: keyof typeof contactErrors) => {
  const [status, message] = contactErrors[code];

  return httpError(status, code, message);
};
