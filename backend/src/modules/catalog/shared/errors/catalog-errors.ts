import { HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '../../../../../generated/prisma/client.js';

export function catalogError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

export function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
