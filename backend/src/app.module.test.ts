import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { PrismaService } from './database/prisma.service.js';

test('the full application resolves cross-module guards without a database connection', async () => {
  process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:5432/unused';
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
  process.env.FRONTEND_URL = 'http://127.0.0.1:3001';
  const { AppModule } = await import('./app.module.js');
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();
  const app = module.createNestApplication();
  try {
    await app.init();
    assert.ok(app.get(AppModule));
  } finally {
    await app.close();
  }
});
