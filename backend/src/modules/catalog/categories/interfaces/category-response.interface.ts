import type { CatalogStatus } from '../../shared/enums/catalog-status.enum.js';

export interface CategoryResponse {
  id: string;
  name: string;
  description: string | null;
  status: CatalogStatus;
}
