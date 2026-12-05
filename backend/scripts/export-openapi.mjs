import 'reflect-metadata';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Test } from '@nestjs/testing';
import { configureHttp, createOpenApiDocument } from '../dist/src/config/configure-http.js';
import { PrismaService } from '../dist/src/database/prisma.service.js';

// Metadata export never connects to, seeds or changes a database.
process.env.DATABASE_URL ??= 'postgresql://unused:unused@127.0.0.1:5432/unused';
// ConfigModule validates during module evaluation, so import after setting the placeholder.
const { AppModule } = await import('../dist/src/app.module.js');
const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(PrismaService)
  .useValue({})
  .compile();
const app = module.createNestApplication({ logger: false });

try {
  configureHttp(app, { swagger: false });
  const document = createOpenApiDocument(app);
  const target = fileURLToPath(new URL('../../docs/integration/', import.meta.url));

  await mkdir(target, { recursive: true });
  await writeFile(`${target}/openapi.json`, `${JSON.stringify(document, null, 2)}\n`);

  function example(schema, depth = 0) {
    if (!schema || depth > 4) {
      return undefined;
    }

    if (schema.$ref) {
      return example(document.components.schemas[schema.$ref.split('/').at(-1)], depth + 1);
    }

    if (schema.example !== undefined || schema.default !== undefined) {
      return schema.example ?? schema.default;
    }

    if (schema.enum) {
      return schema.enum[0];
    }

    if (schema.type === 'object' || schema.properties) {
      return Object.fromEntries(
        Object.entries(schema.properties ?? {})
          .filter(([key]) => schema.required?.includes(key))
          .map(([key, value]) => [key, example(value, depth + 1)]),
      );
    }

    if (schema.type === 'array') {
      return [example(schema.items, depth + 1)];
    }

    if (schema.type === 'boolean') {
      return false;
    }

    if (['number', 'integer'].includes(schema.type)) {
      return schema.minimum ?? 1;
    }

    return schema.format === 'uuid'
      ? '00000000-0000-4000-8000-000000000001'
      : schema.format === 'date-time'
        ? '2026-11-21T00:00:00.000Z'
        : schema.format === 'date'
          ? '2026-11-21'
          : 'REPLACE_ME';
  }

  const groups = new Map();
  let count = 0;

  for (const [route, operations] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) {
        continue;
      }

      const tag = operation.tags?.[0] ?? 'Other';
      const items = groups.get(tag) ?? [];
      const schema = operation.requestBody?.content?.['application/json']?.schema;
      const query = (operation.parameters ?? [])
        .filter((parameter) => parameter.in === 'query')
        .map((parameter) => ({
          key: parameter.name,
          value: String(example(parameter.schema) ?? ''),
          disabled: !parameter.required,
        }));
      const urlPath = route.replace(/\{([^}]+)\}/g, '{{$1}}');

      items.push({
        name: operation.summary ?? operation.operationId,
        request: {
          method: method.toUpperCase(),
          header: schema ? [{ key: 'Content-Type', value: 'application/json' }] : [],
          auth: operation.security?.length === 0 ? { type: 'noauth' } : undefined,
          url: {
            raw: `{{baseUrl}}${urlPath}`,
            host: ['{{baseUrl}}'],
            path: urlPath.slice(1).split('/'),
            query,
          },
          description:
            operation.description ?? 'Replace sample IDs and body values before sending.',
          ...(schema
            ? {
                body: {
                  mode: 'raw',
                  raw: JSON.stringify(example(schema), null, 2),
                  options: { raw: { language: 'json' } },
                },
              }
            : {}),
        },
        response: [],
      });
      groups.set(tag, items);
      count += 1;
    }
  }

  await writeFile(
    `${target}/retail.postman_collection.json`,
    `${JSON.stringify(
      {
        info: {
          name: document.info.title,
          schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
        },
        auth: {
          type: 'bearer',
          bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }],
        },
        variable: [
          { key: 'baseUrl', value: 'http://localhost:3000' },
          { key: 'accessToken', value: '' },
        ],
        item: [...groups].map(([name, item]) => ({ name, item })),
      },
      null,
      2,
    )}\n`,
  );
  process.stdout.write(`Exported ${count} operations to docs/integration.\n`);
} finally {
  await app.close();
}
