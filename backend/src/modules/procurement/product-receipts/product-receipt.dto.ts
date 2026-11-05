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
  ValidateNested,
} from 'class-validator';
import { receipt_status } from '../../../../generated/prisma/enums.js';
import {
  IsCalendarDate,
  IsPositiveQuantity,
  PageQueryDto,
  trimInput,
} from '../../../common/request-validation.js';

export class ProductReceiptItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  importOrderItemId!: string;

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

export class CreateProductReceiptDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  importOrderId!: string;

  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  receivedDate!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string | null;

  @ApiProperty({ type: () => [ProductReceiptItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ArrayUnique((item: ProductReceiptItemDto | null) =>
    typeof item?.importOrderItemId === 'string'
      ? item.importOrderItemId.toLowerCase()
      : item?.importOrderItemId,
  )
  @ValidateNested({ each: true })
  @Type(() => ProductReceiptItemDto)
  items!: ProductReceiptItemDto[];
}

export class UpdateProductReceiptDto extends PartialType(CreateProductReceiptDto, {
  skipNullProperties: false,
}) {}

export class CancelProductReceiptDto {
  @ApiProperty({ maxLength: 1000 })
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}

export class ProductReceiptsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  importOrderId?: string;

  @ApiPropertyOptional({ enum: receipt_status })
  @IsOptional()
  @IsEnum(receipt_status)
  status?: receipt_status;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  fromDate?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  toDate?: string;
}
