import { HttpException, HttpStatus } from '@nestjs/common';

export interface HttpErrorBody {
  code: string;
  message: string;
}

export function httpError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message } satisfies HttpErrorBody, status);
}

export const badRequest = (code: string, message: string): HttpException =>
  httpError(HttpStatus.BAD_REQUEST, code, message);

export const unauthorized = (code: string, message: string): HttpException =>
  httpError(HttpStatus.UNAUTHORIZED, code, message);

export const forbidden = (code: string, message: string): HttpException =>
  httpError(HttpStatus.FORBIDDEN, code, message);

export const notFound = (code: string, message: string): HttpException =>
  httpError(HttpStatus.NOT_FOUND, code, message);

export const conflict = (code: string, message: string): HttpException =>
  httpError(HttpStatus.CONFLICT, code, message);

export const serviceUnavailable = (code: string, message: string): HttpException =>
  httpError(HttpStatus.SERVICE_UNAVAILABLE, code, message);

export const internalServerError = (
  code = 'INTERNAL_SERVER_ERROR',
  message = 'An unexpected error occurred',
): HttpException => httpError(HttpStatus.INTERNAL_SERVER_ERROR, code, message);
