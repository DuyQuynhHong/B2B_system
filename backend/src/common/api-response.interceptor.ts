import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, map } from 'rxjs';

export interface PaginatedResult<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface MessageResult {
  message: string;
}

function isPaginatedResult(value: unknown): value is PaginatedResult<unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return Array.isArray(record.data) && typeof record.meta === 'object' && record.meta !== null;
}

function isMessageResult(value: unknown): value is MessageResult {
  return typeof value === 'object' && value !== null
    && typeof (value as Record<string, unknown>).message === 'string'
    && Object.keys(value).length === 1;
}

@Injectable()
export class ApiResponseInterceptor<T> implements NestInterceptor<T, unknown> {
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<unknown> {
    return next.handle().pipe(map((value: unknown) => {
      if (isPaginatedResult(value)) return { success: true as const, ...value };
      if (isMessageResult(value)) return { success: true as const, ...value };
      return { success: true as const, data: value };
    }));
  }
}
