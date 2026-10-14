import { IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CatalogListQueryDto } from '../../shared/dto/catalog-list-query.dto.js';

export class ProductListQueryDto extends CatalogListQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;
}
