import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HealthController } from './health.controller.js';

test('liveness works without a database or identity service', () => {
  assert.deepEqual(new HealthController().live(), { status: 'ok' });
});
