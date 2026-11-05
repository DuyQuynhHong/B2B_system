import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { import_order_status } from '../../../../../generated/prisma/enums.js';
import { IsOrderDate, TrimOrderString } from './import-order-fields.js';

export class ListImportOrdersQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1, maximum: 1_000_000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1;

  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @TrimOrderString()
  @IsString()
  @MaxLength(200)
  keyword?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  supplierId?: string;

  @ApiPropertyOptional({ enum: import_order_status })
  @IsOptional()
  @IsEnum(import_order_status)
  status?: import_order_status;

  @ApiPropertyOptional({ type: String, format: 'date' })
  @IsOptional()
  @IsOrderDate()
  fromDate?: string;

  @ApiPropertyOptional({ type: String, format: 'date' })
  @IsOptional()
  @IsOrderDate()
  toDate?: string;
}
