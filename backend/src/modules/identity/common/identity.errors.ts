import { HttpException, HttpStatus } from '@nestjs/common';

export function identityError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
