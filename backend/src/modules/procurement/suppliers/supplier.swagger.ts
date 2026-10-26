import { applyDecorators, Type } from '@nestjs/common';
import { ApiResponse, getSchemaPath } from '@nestjs/swagger';

export function ApiSupplierData(model: Type<unknown>, options: { status?: number; list?: boolean } = {}) {
  return applyDecorators(ApiResponse({
    status: options.status ?? 200,
    schema: {
      type: 'object',
      required: options.list ? ['success', 'data', 'meta'] : ['success', 'data'],
      properties: {
        success: { type: 'boolean', example: true },
        data: options.list
          ? { type: 'array', items: { $ref: getSchemaPath(model) } }
          : { $ref: getSchemaPath(model) },
        ...(options.list ? { meta: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer' },
            limit: { type: 'integer' },
            total: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        } } : {}),
      },
    },
  }));
}
