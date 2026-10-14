import type { CategoryResponse } from '../../categories/interfaces/category-response.interface.js';
import type { CatalogStatus } from '../../shared/enums/catalog-status.enum.js';

export interface ProductResponse {
  id: string;
  code: string;
  name: string;
  category: CategoryResponse;
  unit: string;
  basePrice: string;
  status: CatalogStatus;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}
