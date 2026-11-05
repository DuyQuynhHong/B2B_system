import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
import { TrimOrderString } from './import-order-fields.js';

export class ImportOrderActionDto {
  @ApiPropertyOptional({ maxLength: 4000 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @TrimOrderString()
  @IsString()
  @MaxLength(4000)
  note?: string;
}

export class CancelImportOrderDto {
  @ApiProperty({ maxLength: 1000 })
  @TrimOrderString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}
