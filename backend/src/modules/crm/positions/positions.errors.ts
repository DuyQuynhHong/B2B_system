import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const positionErrors = {
  POSITION_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Position not found'],
  POSITION_CONFLICT: [HttpStatus.CONFLICT, 'Position name already exists'],
} as const;

export const positionError = (code: keyof typeof positionErrors) => {
  const [status, message] = positionErrors[code];

  return httpError(status, code, message);
};
