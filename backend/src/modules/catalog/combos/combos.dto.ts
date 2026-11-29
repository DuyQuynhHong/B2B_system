import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import * as Lines from '../../../common/dto/document-lines.dto.js';
import { CatalogClassificationDto } from '../../../common/dto/catalog-classification.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreateComboDto extends CatalogClassificationDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'], type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: 'ACTIVE' | 'INACTIVE';

  @ApiPropertyOptional({ type: () => Lines.ComboLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => Lines.ComboLineDto)
  items?: Lines.ComboLineDto[];

  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 250, type: 'string' })
  @IsString()
  @MaxLength(250)
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  sellingPrice!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  barcode?: string | null;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  purchasePrice?: string;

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
  @MaxLength(2048)
  imageUrl?: string | null;

  @ApiPropertyOptional({ type: () => ComboAttributeDto, isArray: true, nullable: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ComboAttributeDto)
  attributes?: ComboAttributeDto[] | null;
}

export class ComboAttributeDto {
  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ maxLength: 50, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  unit?: string | null;
}

export class ReplaceComboItemsDto {
  @ApiProperty({ type: () => Lines.ComboLineDto, isArray: true })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.ComboLineDto)
  items!: Lines.ComboLineDto[];
}

export class AddComboItemDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  quantity!: string;
}

export class UpdateComboDto extends PartialType(
  PickType(CreateComboDto, [
    'code',
    'name',
    'sellingPrice',
    'barcode',
    'purchasePrice',
    'taxRate',
    'warrantyMonths',
    'description',
    'imageUrl',
    'status',
    'items',
    'categoryId',
    'brandId',
    'attributes',
  ] as const),
  { skipNullProperties: false },
) {}

export class UpdateComboItemDto {
  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  quantity!: string;
}

export {
  EmptyActionDto as RemoveComboItemDto,
  EntityStatusUpdateDto as UpdateComboStatusDto,
} from '../../../common/dto/action.dto.js';
