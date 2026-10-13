import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  const tokens = new TokenService(new ConfigService({
    JWT_SECRET: 'test-secret-that-is-at-least-32-characters',
  }));
  const token = tokens.sign({ id: 'user-id', username: 'admin', role: 'ADMIN' });
  assert.deepEqual(tokens.verify(token), { id: 'user-id', username: 'admin', role: 'ADMIN' });
  assert.equal(tokens.verify(`${token.slice(0, -1)}x`), null);
});
