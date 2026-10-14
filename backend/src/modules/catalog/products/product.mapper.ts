import { Prisma } from '../../../../generated/prisma/client.js';
import { toCategoryResponse } from '../categories/category.mapper.js';
import type { ProductResponse } from './interfaces/product-response.interface.js';

export const productWithCategory = { product_categories: true } as const;
type ProductWithCategory = Prisma.productsGetPayload<{ include: typeof productWithCategory }>;

export function toProductResponse(row: ProductWithCategory): ProductResponse {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: toCategoryResponse(row.product_categories),
    unit: row.unit,
    basePrice: row.base_price.toString(),
    status: row.status,
    description: row.description,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
