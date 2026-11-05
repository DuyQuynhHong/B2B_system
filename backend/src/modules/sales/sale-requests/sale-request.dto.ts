import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { sale_request_status } from '../../../../generated/prisma/enums.js';
import {
  IsCalendarDate,
  IsPositiveQuantity,
  PageQueryDto,
  trimInput,
  uuidKey,
} from '../../../common/request-validation.js';

export class SaleRequestItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ type: String, example: '10.000' })
  @IsPositiveQuantity()
  quantity!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string | null;
}

export class CreateSaleRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  requestedByContactId!: string;

  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  requestedDate!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string | null;

  @ApiProperty({ type: () => [SaleRequestItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ArrayUnique(uuidKey)
  @ValidateNested({ each: true })
  @Type(() => SaleRequestItemDto)
  items!: SaleRequestItemDto[];
}

export class UpdateSaleRequestDto extends PartialType(CreateSaleRequestDto, {
  skipNullProperties: false,
}) {}

export class ApproveSaleRequestDto {
  @ApiPropertyOptional({ maxLength: 4000 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string;
}

export class SaleRequestReasonDto {
  @ApiProperty({ maxLength: 1000 })
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}

export class SaleRequestsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  contactId?: string;

  @ApiPropertyOptional({ enum: sale_request_status })
  @IsOptional()
  @IsEnum(sale_request_status)
  status?: sale_request_status;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  fromDate?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  toDate?: string;
}
