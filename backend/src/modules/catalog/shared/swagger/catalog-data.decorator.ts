import { applyDecorators, Type } from '@nestjs/common';
import { ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { PageMetaResponse } from '../responses/page-meta.response.js';

export function ApiCatalogData(model: Type<unknown>, options: { status?: number; list?: boolean } = {}) {
  const data = options.list
    ? { type: 'array' as const, items: { $ref: getSchemaPath(model) } }
    : { $ref: getSchemaPath(model) };
  return applyDecorators(ApiResponse({
    status: options.status ?? 200,
    schema: {
      type: 'object',
      required: options.list ? ['success', 'data', 'meta'] : ['success', 'data'],
      properties: {
        success: { type: 'boolean', example: true },
        data,
        ...(options.list ? { meta: { $ref: getSchemaPath(PageMetaResponse) } } : {}),
      },
    },
  }));
}
