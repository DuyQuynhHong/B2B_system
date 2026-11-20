import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEnvironment } from './validate-env.js';

const frontendUrl = 'http://localhost:5173';

test('environment uses safe local defaults', () => {
  const values = validateEnvironment({
    FRONTEND_URL: frontendUrl,
  });

  assert.equal(values.PORT, 3000);
  assert.equal(values.HOST, '127.0.0.1');
  assert.equal(values.NODE_ENV, 'development');
  assert.equal(validateEnvironment({}).FRONTEND_URL, 'http://localhost:3001');
});

test('environment rejects an invalid port', () => {
  assert.throws(() => validateEnvironment({ PORT: '0' }), /PORT/);
});

test('frontend URLs use HTTP(S) and cannot break reset links or CORS', () => {
  for (const FRONTEND_URL of [
    'javascript:alert(1)',
    'ftp://example.test',
    'https://user:password@example.test',
    'https://example.test/?token=x',
    'https://example.test/#fragment',
  ]) {
    assert.throws(() => validateEnvironment({ FRONTEND_URL }), /FRONTEND_URL/);
  }

  assert.equal(
    validateEnvironment({
      FRONTEND_URL: 'https://example.test/app/',
    }).FRONTEND_URL,
    'https://example.test/app',
  );
});
