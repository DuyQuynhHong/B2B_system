import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiProperty, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import type { PageMeta } from './paginated-result.js';

class PageMetaResponse implements PageMeta {
  @ApiProperty({ type: 'integer', minimum: 1 })
  page!: number;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: 100 })
  limit!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  total!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  totalPages!: number;
}

// Documentation only; the global interceptor creates the actual response envelope.
export function ApiData(
  model: Type<unknown>,
  options: { status?: number; list?: boolean; array?: boolean } = {},
) {
  return applyDecorators(
    ApiExtraModels(model, ...(options.list ? [PageMetaResponse] : [])),
    ApiResponse({
      status: options.status ?? 200,
      schema: {
        type: 'object',
        required: options.list ? ['success', 'data', 'meta'] : ['success', 'data'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data:
            options.list || options.array
              ? { type: 'array', items: { $ref: getSchemaPath(model) } }
              : { $ref: getSchemaPath(model) },
          ...(options.list ? { meta: { $ref: getSchemaPath(PageMetaResponse) } } : {}),
        },
      },
    }),
  );
}

export function ApiMessage() {
  return ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      required: ['success', 'message'],
      properties: {
        success: { type: 'boolean', enum: [true] },
        message: { type: 'string' },
      },
    },
  });
}
