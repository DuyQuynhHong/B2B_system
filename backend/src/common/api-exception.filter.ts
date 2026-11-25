import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { API_MESSAGES } from './api-messages.js';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost) {
    if (!(exception instanceof HttpException)) {
      this.logger.error(
        'Unhandled request error',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const statusCode =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const response = exception instanceof HttpException ? exception.getResponse() : null;
    const payload =
      response && typeof response === 'object' ? (response as Record<string, unknown>) : null;
    const messages = Array.isArray(payload?.message)
      ? payload.message.filter((item): item is string => typeof item === 'string')
      : undefined;
    const validationErrors = statusCode === HttpStatus.BAD_REQUEST ? messages : undefined;
    const details = Array.isArray(payload?.details)
      ? payload.details.filter((item): item is string => typeof item === 'string')
      : validationErrors;
    const message = validationErrors
      ? API_MESSAGES.VALIDATION_FAILED
      : typeof payload?.message === 'string'
        ? payload.message
        : typeof response === 'string'
          ? response
          : messages?.length
            ? messages.join('; ')
            : statusCode === HttpStatus.INTERNAL_SERVER_ERROR
              ? API_MESSAGES.INTERNAL_ERROR
              : API_MESSAGES.REQUEST_FAILED;
    const code =
      typeof payload?.code === 'string'
        ? payload.code
        : validationErrors
          ? 'VALIDATION_ERROR'
          : statusCode === HttpStatus.INTERNAL_SERVER_ERROR
            ? 'INTERNAL_ERROR'
            : `HTTP_${statusCode}`;

    const body = {
      success: false as const,
      statusCode,
      code,
      message,
      ...(details ? { details } : {}),
    };
    const { httpAdapter } = this.adapterHost;

    httpAdapter.reply(host.switchToHttp().getResponse(), body, statusCode);
  }
}
