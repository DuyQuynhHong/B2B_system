import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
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
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const schemas = document.components?.schemas ?? {};
    const checkReferences = (value: unknown): void => {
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
            `Unresolved Swagger schema: ${entry}`,
          );
        } else {
          checkReferences(entry);
        }
      }
    };

    checkReferences(document);

    for (const name of ['UserResponseModel', 'AuthResponseModel', 'PageMetaResponse']) {
      assert.ok(schemas[name]);
    }

    for (const [name, field] of [
      ['CreateCustomerDto', 'phone'],
      ['CreateSupplierDto', 'taxCode'],
      ['UpdateUserDto', 'phone'],
      ['CreateDiscountPolicyDto', 'productId'],
      ['CreatePriceListDto', 'customerId'],
    ] as const) {
      const schema = schemas[name];

      assert.ok(schema && 'properties' in schema, `Missing schema ${name}`);
      const property = schema.properties?.[field];

      assert.ok(property && 'type' in property);
      assert.equal(property.type, 'string', `${name}.${field} is a scalar string`);
      assert.equal(property.nullable, true);
    }
  } finally {
    await app.close();
  }
});
