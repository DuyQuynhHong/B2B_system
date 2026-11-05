import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

test('password hashes are salted and verifiable', async () => {
  const passwords = new PasswordService();
  const first = await passwords.hash('StrongPassword123');
  const second = await passwords.hash('StrongPassword123');

  assert.notEqual(first, second);
  assert.equal(await passwords.verify('StrongPassword123', first), true);
  assert.equal(await passwords.verify('WrongPassword123', first), false);
});

test('access tokens reject tampering', () => {
  const tokens = new TokenService(
    new ConfigService({
      JWT_SECRET: 'test-secret-that-is-at-least-32-characters',
    }),
  );
  const identity = {
    id: 'user-id',
    username: 'admin',
    role: 'ADMIN',
    sessionId: 'session-id',
    accessTokenId: 'access-token-id',
  };
  const token = tokens.sign(identity);

  assert.deepEqual(tokens.verifyOrThrow(token), identity);
  assert.throws(() => tokens.verifyOrThrow(token + 'x'), HttpException);
});

// These tokens are deliberately signed: validation must reject invalid claims
// even when their signature is correct.
test('access tokens distinguish expiry and reject malformed signed claims', async () => {
  const { createHmac } = await import('node:crypto');
  const secret = 'test-secret-that-is-at-least-32-characters';
  const tokens = new TokenService(new ConfigService({ JWT_SECRET: secret }));
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    sub: 'user-id',
    username: 'admin',
    role: 'ADMIN',
    sid: 'session-id',
    jti: 'access-id',
    iat: now - 1000,
    exp: now - 1,
  };
  const signed = (payload: object, header = { alg: 'HS256', typ: 'JWT' }) => {
    const body = [header, payload]
      .map((value) => Buffer.from(JSON.stringify(value)).toString('base64url'))
      .join('.');

    return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
  };
  const code = (expected: string) => (error: unknown) =>
    error instanceof HttpException &&
    error.getStatus() === 401 &&
    (error.getResponse() as { code: string }).code === expected;

  assert.throws(() => tokens.verifyOrThrow(signed(claims)), code('ACCESS_TOKEN_EXPIRED'));
  const valid = signed({ ...claims, iat: now, exp: now + 900 });

  assert.throws(() => tokens.verifyOrThrow(valid + '.extra'), code('INVALID_ACCESS_TOKEN'));
  assert.throws(
    () => tokens.verifyOrThrow(signed({ ...claims, exp: 1e100 })),
    code('INVALID_ACCESS_TOKEN'),
  );
  assert.throws(
    () => tokens.verifyOrThrow(signed({ ...claims, iat: now + 10, exp: now + 900 })),
    code('INVALID_ACCESS_TOKEN'),
  );
  assert.throws(
    () => tokens.verifyOrThrow(signed(claims, { alg: 'none', typ: 'JWT' })),
    code('INVALID_ACCESS_TOKEN'),
  );
});
