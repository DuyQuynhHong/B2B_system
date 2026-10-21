import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

export interface HttpErrorBody {
  code: string;
  message: string;
}

export function httpError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message } satisfies HttpErrorBody, status);
}

export const badRequest = (code: string, message: string): HttpException =>
  new BadRequestException({ code, message } satisfies HttpErrorBody);

export const unauthorized = (code: string, message: string): HttpException =>
  new UnauthorizedException({ code, message } satisfies HttpErrorBody);

export const forbidden = (code: string, message: string): HttpException =>
  new ForbiddenException({ code, message } satisfies HttpErrorBody);

export const notFound = (code: string, message: string): HttpException =>
  new NotFoundException({ code, message } satisfies HttpErrorBody);

export const conflict = (code: string, message: string): HttpException =>
  new ConflictException({ code, message } satisfies HttpErrorBody);

export const serviceUnavailable = (code: string, message: string): HttpException =>
  new ServiceUnavailableException({ code, message } satisfies HttpErrorBody);

export const internalServerError = (
  code = 'INTERNAL_SERVER_ERROR',
  message = 'An unexpected error occurred',
): HttpException => new InternalServerErrorException({ code, message } satisfies HttpErrorBody);
