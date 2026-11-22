import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class ImportProductsDto {
  @ApiPropertyOptional({ type: () => CreateProductDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => CreateProductDto)
  rows?: CreateProductDto[];

  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string | null;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  barcode?: string | null;

  @ApiProperty({ maxLength: 250, type: 'string' })
  @IsString()
  @MaxLength(250)
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ maxLength: 50, type: 'string' })
  @IsString()
  @MaxLength(50)
  @IsNotEmpty()
  unit!: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  purchasePrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  sellingPrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  taxRate?: string;

  @ApiPropertyOptional({ type: 'integer' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  warrantyMonths?: number;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  imageUrl?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  @ApiPropertyOptional({ type: () => ProductAttributeDto, isArray: true, nullable: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeDto)
  attributes?: ProductAttributeDto[] | null;
}

export class ProductAttributeDto {
  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ maxLength: 50, type: 'string', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  unit?: string | null;
}

export class CreateProductDto {
  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string | null;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  barcode?: string | null;

  @ApiProperty({ maxLength: 250, type: 'string' })
  @IsString()
  @MaxLength(250)
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ maxLength: 50, type: 'string' })
  @IsString()
  @MaxLength(50)
  @IsNotEmpty()
  unit!: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  purchasePrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  sellingPrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  taxRate?: string;

  @ApiPropertyOptional({ type: 'integer' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  warrantyMonths?: number;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  imageUrl?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  @ApiPropertyOptional({ type: () => ProductAttributeDto, isArray: true, nullable: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeDto)
  attributes?: ProductAttributeDto[] | null;
}

export class UploadProductImageDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2048)
  url?: string;

  @ApiPropertyOptional({ type: Number, minimum: 0, maximum: 10000 })
  @ValidateIf((_object, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

export class UpdateProductDto extends PartialType(
  PickType(CreateProductDto, [
    'code',
    'sku',
    'barcode',
    'name',
    'unit',
    'purchasePrice',
    'sellingPrice',
    'taxRate',
    'warrantyMonths',
    'description',
    'imageUrl',
    'categoryId',
    'brandId',
    'attributes',
  ] as const),
  { skipNullProperties: false },
) {}

export {
  EmptyActionDto as DeleteProductImageDto,
  EntityStatusUpdateDto as UpdateProductStatusDto,
} from '../../../common/dto/action.dto.js';
