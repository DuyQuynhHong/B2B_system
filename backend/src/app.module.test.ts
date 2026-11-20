import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

test('the reset application exposes only liveness without database or auth configuration', async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();

  try {
    await app.init();
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());

    assert.deepEqual(Object.keys(document.paths), ['/health']);
    assert.ok(document.paths['/health']?.get);
  } finally {
    await app.close();
  }
});
