import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { PrismaService } from './database/prisma.service.js';

test('the application resolves auth and business modules with a mocked database', async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();
  const app = module.createNestApplication();

  try {
    await app.init();
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());

    assert.ok(Object.keys(document.paths).length >= 12);
    assert.ok(document.paths['/health']?.get);
    assert.ok(document.paths['/auth/register-business']?.post);
    assert.ok(document.paths['/auth/me']?.get);
    assert.ok(document.paths['/business']?.get);
    assert.ok(document.paths['/business']?.patch);
    assert.ok(document.paths['/business/limits']?.get);
    assert.ok(document.paths['/customers']?.get);
    assert.ok(document.paths['/management-assistant/questions']?.post);
    assert.deepEqual(
      Object.keys(document.paths).filter((path) =>
        /^\/(quotations|customer-groups|positions)(\/|$)/.test(path),
      ),
      [],
    );
    const schemas = document.components?.schemas ?? {};
    const inspectReferences = (value: unknown): void => {
      if (!value || typeof value !== 'object') {
        return;
      }

      for (const [key, entry] of Object.entries(value)) {
        if (
          key === '$ref' &&
          typeof entry === 'string' &&
          entry.startsWith('#/components/schemas/')
        ) {
          assert.ok(
            schemas[entry.slice('#/components/schemas/'.length)],
            `Missing schema ${entry}`,
          );
        } else {
          inspectReferences(entry);
        }
      }
    };

    inspectReferences(document);
  } finally {
    await app.close();
  }
});
