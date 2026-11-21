import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { PaginatedResult } from './paginated-result.js';
import { DataVisibilityService } from './authorization/data-visibility.service.js';
import type { AuthRequest } from '../modules/identity/auth.types.js';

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
  constructor(private readonly visibility: DataVisibilityService) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<ControllerResult<T>>,
  ): Observable<ApiResponse<T>> {
    const principal = context.switchToHttp?.().getRequest<AuthRequest>().principal;
    const permissions = principal?.permissions ?? [];

    return next.handle().pipe(
      map((result): ApiResponse<T> => {
        if (result instanceof StreamableFile) {
          return result;
        }

        if (result instanceof PaginatedResult) {
          return {
            success: true,
            data: this.visibility.project(result.data, permissions),
            meta: result.meta,
          };
        }

        if (isMessageResult(result)) {
          return { success: true, message: result.message };
        }

        return { success: true, data: this.visibility.project(result as T, permissions) };
      }),
    );
  }
}
