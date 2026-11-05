import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordResetMailer } from './password-reset-mailer.service.js';

test('password reset mail maps network and provider failures to the same safe error and bounds delivery time', async (context) => {
  const mailer = new PasswordResetMailer(
    new ConfigService({
      FRONTEND_URL: 'https://example.test',
      NODE_ENV: 'production',
      RESEND_API_KEY: 'test',
      RESET_MAIL_FROM: 'test@example.test',
    }),
  );
  const fetchMock = context.mock.method(
    globalThis,
    'fetch',
    async (_url: unknown, options?: RequestInit) => {
      assert.ok(options?.signal instanceof AbortSignal);

      throw new Error('private provider details');
    },
  );
  const expected = (error: unknown) =>
    error instanceof HttpException &&
    error.getStatus() === 503 &&
    (error.getResponse() as { code: string }).code === 'MAIL_DELIVERY_FAILED';

  await assert.rejects(mailer.send('user@example.test', 'token'), expected);
  fetchMock.mock.mockImplementation(async () => new Response(null, { status: 500 }));
  await assert.rejects(mailer.send('user@example.test', 'token'), expected);
});
