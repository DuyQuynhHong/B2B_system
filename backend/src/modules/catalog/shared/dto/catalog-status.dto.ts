import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CatalogStatus } from '../enums/catalog-status.enum.js';

export class CatalogStatusDto {
  @ApiProperty({ enum: CatalogStatus })
  @IsEnum(CatalogStatus)
  status!: CatalogStatus;
}
