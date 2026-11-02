import { ApiProperty } from '@nestjs/swagger';
import { CategoryResponseModel } from '../../categories/responses/category.response.js';
import { CatalogStatus } from '../../shared/enums/catalog-status.enum.js';
import type { ProductResponse } from '../interfaces/product-response.interface.js';

export class ProductResponseModel implements ProductResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: CategoryResponseModel })
  category!: CategoryResponseModel;

  @ApiProperty()
  unit!: string;

  @ApiProperty({ type: String, example: '123.4500' })
  basePrice!: string;

  @ApiProperty({ enum: CatalogStatus })
  status!: CatalogStatus;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string;
}
