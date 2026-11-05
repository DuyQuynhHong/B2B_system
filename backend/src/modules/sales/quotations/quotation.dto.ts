import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { quotation_status } from '../../../../generated/prisma/enums.js';
import {
  IsCalendarDate,
  PageQueryDto,
  trimInput,
  uuidKey,
} from '../../../common/request-validation.js';
import { PricedItemDto } from '../shared/sales.dto.js';

export class CreateQuotationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  customerId!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  saleRequestId?: string | null;

  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  validFrom!: string;

  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  validUntil!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string | null;

  @ApiProperty({ type: () => [PricedItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ArrayUnique(uuidKey)
  @ValidateNested({ each: true })
  @Type(() => PricedItemDto)
  items!: PricedItemDto[];
}

export class UpdateQuotationDto extends PartialType(
  PickType(CreateQuotationDto, ['validFrom', 'validUntil', 'note', 'items'] as const),
  { skipNullProperties: false },
) {}

export class QuotationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  saleRequestId?: string;

  @ApiPropertyOptional({ enum: quotation_status })
  @IsOptional()
  @IsEnum(quotation_status)
  status?: quotation_status;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  validOn?: string;
}
