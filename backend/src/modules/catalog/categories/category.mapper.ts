import type { product_categories } from '../../../../generated/prisma/client.js';
import type { CategoryResponse } from './interfaces/category-response.interface.js';

type CategoryFields = Pick<product_categories, 'id' | 'name' | 'description' | 'status'>;

export function toCategoryResponse(category: CategoryFields): CategoryResponse {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    status: category.status,
  };
}
