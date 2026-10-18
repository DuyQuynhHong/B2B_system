import type { HttpException, HttpStatus } from '@nestjs/common';
import { httpError } from '../../../../common/http-errors.js';
import { Prisma } from '../../../../../generated/prisma/client.js';

export function catalogError(status: HttpStatus, code: string, message: string): HttpException {
  return httpError(status, code, message);
}

export function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
