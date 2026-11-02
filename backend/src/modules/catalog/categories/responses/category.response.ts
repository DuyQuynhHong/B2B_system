import { ApiProperty } from '@nestjs/swagger';
import { CatalogStatus } from '../../shared/enums/catalog-status.enum.js';
import type { CategoryResponse } from '../interfaces/category-response.interface.js';

// Swagger needs a runtime class; the interface is the service contract.
export class CategoryResponseModel implements CategoryResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ enum: CatalogStatus })
  status!: CatalogStatus;
}
