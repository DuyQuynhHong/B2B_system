import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { conflict, notFound } from '../common/http-errors.js';
import { isPrismaError, isPrismaTransactionConflict } from '../common/prisma-errors.js';
import { PrismaService } from './prisma.service.js';

@Injectable()
export class PrismaWriteService {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 30000,
        maxWait: 10000,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw notFound(
          'DOCUMENT_REFERENCE_NOT_FOUND',
          'The document or a referenced record no longer exists',
        );
      }

      if (isPrismaError(error, 'P2003')) {
        throw conflict(
          'DOCUMENT_REFERENCE_CHANGED',
          'Document references changed; reload and retry',
        );
      }

      if (isPrismaError(error, 'P2002') || isPrismaTransactionConflict(error)) {
        throw conflict(
          'DOCUMENT_CONCURRENT_MODIFICATION',
          'The document or stock changed concurrently; reload and retry',
        );
      }

      throw error;
    }
  }
}
