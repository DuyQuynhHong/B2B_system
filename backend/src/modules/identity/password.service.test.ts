import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PasswordService } from './password.service.js';

test('password hashes are salted, verifiable and preserve whitespace', async () => {
  const service = new PasswordService();
  const password = ' Correct horse battery staple! ';
  const first = await service.hash(password);
  const second = await service.hash(password);

  assert.notEqual(first, second);
  assert.ok(!first.includes(password));
  assert.equal(await service.verify(password, first), true);
  assert.equal(await service.verify(password.trim(), first), false);
  assert.equal(await service.verify('Wrong password!', first), false);
});

test('missing or malformed stored password hashes never authenticate', async () => {
  const service = new PasswordService();

  for (const encoded of [null, '', 'scrypt-v1$bad$bad', 'plaintext-password']) {
    assert.equal(await service.verify('not-an-account-password', encoded), false);
  }
});
