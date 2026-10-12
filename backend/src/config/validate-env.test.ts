import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEnvironment } from './validate-env.js';

const databaseUrl = 'postgresql://example:secret@localhost:5432/b2b_system';

test('environment uses safe local defaults', () => {
  const values = validateEnvironment({ DATABASE_URL: databaseUrl });
  assert.equal(values.PORT, 3000);
  assert.equal(values.HOST, '127.0.0.1');
  assert.equal(values.NODE_ENV, 'development');
});

test('environment rejects a missing database URL', () => {
  assert.throws(() => validateEnvironment({}), /DATABASE_URL is required/);
});

test('environment rejects an invalid port', () => {
  assert.throws(() => validateEnvironment({ DATABASE_URL: databaseUrl, PORT: '0' }), /PORT/);
});
