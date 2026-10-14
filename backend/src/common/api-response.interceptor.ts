import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { PaginatedResult } from './paginated-result.js';

@Injectable()
export class ApiResponseInterceptor<T> implements NestInterceptor<T, unknown> {
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<unknown> {
    return next.handle().pipe(map((result) => result instanceof PaginatedResult
      ? { success: true as const, data: result.data, meta: result.meta }
      : { success: true as const, data: result }));
  }
}
