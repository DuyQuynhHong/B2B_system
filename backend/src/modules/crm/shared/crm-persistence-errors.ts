import { HttpStatus } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { crmError } from './crm-errors.js';

export function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

export function rethrowCrmWriteError(error: unknown, entity: string): never {
  if (isPrismaError(error, 'P2025')) {
    throw crmError(HttpStatus.NOT_FOUND, `${entity}_NOT_FOUND`, `${entity.replaceAll('_', ' ')} not found`);
  }
  if (isPrismaError(error, 'P2002')) {
    throw crmError(HttpStatus.CONFLICT, `${entity}_CONFLICT`, `${entity.replaceAll('_', ' ')} already exists`);
  }
  if (isPrismaError(error, 'P2003')) {
    throw crmError(HttpStatus.CONFLICT, `${entity}_IN_USE`, `${entity.replaceAll('_', ' ')} is referenced by other records`);
  }
  throw error;
}
