import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsUUID } from 'class-validator';

function trimOptionalId({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() || null : value;
}

export class CatalogClassificationDto {
  @ApiPropertyOptional({ type: 'string', format: 'uuid', nullable: true })
  @Transform(trimOptionalId)
  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  @ApiPropertyOptional({ type: 'string', format: 'uuid', nullable: true })
  @Transform(trimOptionalId)
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;
}
