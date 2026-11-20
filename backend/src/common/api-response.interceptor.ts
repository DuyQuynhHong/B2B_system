import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { PaginatedResult } from './paginated-result.js';

export interface MessageResult {
  message: string;
}

type ControllerResult<T> = T | PaginatedResult<T> | MessageResult | StreamableFile;

type ApiResponse<T> =
  | StreamableFile
  | { success: true; data: T }
  | { success: true; data: T[]; meta: PaginatedResult<T>['meta'] }
  | { success: true; message: string };

function isMessageResult<T>(value: ControllerResult<T>): value is MessageResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string' &&
    Object.keys(value).length === 1
  );
}

@Injectable()
export class ApiResponseInterceptor<T> implements NestInterceptor<
  ControllerResult<T>,
  ApiResponse<T>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<ControllerResult<T>>,
  ): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((result): ApiResponse<T> => {
        if (result instanceof StreamableFile) {
          return result;
        }

        if (result instanceof PaginatedResult) {
          return { success: true, data: result.data, meta: result.meta };
        }

        if (isMessageResult(result)) {
          return { success: true, message: result.message };
        }

        return { success: true, data: result as T };
      }),
    );
  }
}
