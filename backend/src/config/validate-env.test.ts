import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEnvironment } from './validate-env.js';

const frontendUrl = 'http://localhost:5173';
const databaseUrl = 'postgresql://test:test@localhost:5432/b2b_system';

test('environment uses safe local defaults', () => {
  const values = validateEnvironment({
    DATABASE_URL: databaseUrl,
    FRONTEND_URL: frontendUrl,
  });

  assert.equal(values.PORT, 3000);
  assert.equal(values.HOST, '127.0.0.1');
  assert.equal(values.NODE_ENV, 'development');
  assert.equal(values.TRUST_PROXY_HOPS, 0);
  assert.equal(values.DATABASE_POOL_SIZE, 10);
  assert.equal(
    validateEnvironment({ DATABASE_URL: databaseUrl }).FRONTEND_URL,
    'http://localhost:3001',
  );
});

test('proxy trust and pool limits reject unsafe or malformed values', () => {
  for (const value of ['-1', '4', 'true', '1.5']) {
    assert.throws(
      () => validateEnvironment({ DATABASE_URL: databaseUrl, TRUST_PROXY_HOPS: value }),
      /TRUST_PROXY_HOPS/,
    );
  }

  for (const value of ['0', '51', 'NaN', '2.5']) {
    assert.throws(
      () => validateEnvironment({ DATABASE_URL: databaseUrl, DATABASE_POOL_SIZE: value }),
      /DATABASE_POOL_SIZE/,
    );
  }
});

test('environment rejects an invalid port', () => {
  assert.throws(() => validateEnvironment({ DATABASE_URL: databaseUrl, PORT: '0' }), /PORT/);
});

test('frontend URLs use HTTP(S) and cannot break reset links or CORS', () => {
  for (const FRONTEND_URL of [
    'javascript:alert(1)',
    'ftp://example.test',
    'https://user:password@example.test',
    'https://example.test/?token=x',
    'https://example.test/#fragment',
  ]) {
    assert.throws(
      () => validateEnvironment({ DATABASE_URL: databaseUrl, FRONTEND_URL }),
      /FRONTEND_URL/,
    );
  }

  assert.equal(
    validateEnvironment({
      DATABASE_URL: databaseUrl,
      FRONTEND_URL: 'https://example.test/app/',
    }).FRONTEND_URL,
    'https://example.test/app',
  );
});

test('environment requires a valid PostgreSQL connection URL', () => {
  for (const DATABASE_URL of [undefined, '', 'invalid', 'https://example.test']) {
    assert.throws(() => validateEnvironment({ DATABASE_URL }), /DATABASE_URL/);
  }
});

test('password reset file delivery is a development-only option', () => {
  assert.equal(validateEnvironment({ DATABASE_URL: databaseUrl }).PASSWORD_RESET_DELIVERY, 'file');
  assert.equal(
    validateEnvironment({ DATABASE_URL: databaseUrl, NODE_ENV: 'production' })
      .PASSWORD_RESET_DELIVERY,
    'disabled',
  );
  assert.throws(
    () =>
      validateEnvironment({
        DATABASE_URL: databaseUrl,
        NODE_ENV: 'production',
        PASSWORD_RESET_DELIVERY: 'file',
      }),
    /PASSWORD_RESET_DELIVERY/,
  );
});
