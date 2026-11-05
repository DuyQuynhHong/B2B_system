import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ArgumentsHost, ConflictException, HttpException, Logger } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { ApiExceptionFilter } from './api-exception.filter.js';
import {
  badRequest,
  conflict,
  forbidden,
  httpError,
  notFound,
  serviceUnavailable,
  unauthorized,
} from './http-errors.js';

function response(error: unknown) {
  let result: { body: unknown; status: number } | undefined;
  const filter = new ApiExceptionFilter({
    httpAdapter: {
      reply: (_response: unknown, body: unknown, status: number) => {
        result = { body, status };
      },
    },
  } as unknown as HttpAdapterHost);

  filter.catch(error, { switchToHttp: () => ({ getResponse: () => ({}) }) } as ArgumentsHost);

  return result!;
}

test('common HTTP helpers keep feature error codes and messages through the global filter', () => {
  for (const [factory, status] of [
    [badRequest, 400],
    [unauthorized, 401],
    [forbidden, 403],
    [notFound, 404],
    [conflict, 409],
    [serviceUnavailable, 503],
  ] as const) {
    assert.deepEqual(response(factory('FEATURE_ERROR', 'Useful message')), {
      status,
      body: {
        success: false,
        statusCode: status,
        code: 'FEATURE_ERROR',
        message: 'Useful message',
      },
    });
  }

  assert.equal(response(httpError(410, 'EXPIRED', 'Link expired')).status, 410);
});

test('only bad request message arrays become validation errors', () => {
  assert.deepEqual(response(new HttpException({ message: ['name is required', 42] }, 400)).body, {
    success: false,
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: 'Validation failed',
    details: ['name is required'],
  });
  assert.deepEqual(response(new ConflictException(['Conflict details'])).body, {
    success: false,
    statusCode: 409,
    code: 'HTTP_409',
    message: 'Conflict details',
  });
});

test('unexpected exceptions are logged and never expose internal details', (context) => {
  const log = context.mock.method(Logger.prototype, 'error', () => {});
  const error = Object.assign(new Error('private SQL and credentials'), { code: 'P2002' });

  assert.deepEqual(response(error), {
    status: 500,
    body: {
      success: false,
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    },
  });
  assert.equal(log.mock.callCount(), 1);
});
