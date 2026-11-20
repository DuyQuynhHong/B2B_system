import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import * as Lines from '../../../common/dto/document-lines.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreateComboDto {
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
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  imageUrl?: string | null;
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
  PickType(CreateComboDto, ['code', 'name', 'sellingPrice', 'description', 'imageUrl'] as const),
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
