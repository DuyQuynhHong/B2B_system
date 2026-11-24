import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import * as Lines from '../../../common/dto/document-lines.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreateStockAdjustmentDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  warehouseId!: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  adjustmentBranchId?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  reason?: string;

  @ApiPropertyOptional({ type: () => Lines.AdjustmentLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.AdjustmentLineDto)
  items?: Lines.AdjustmentLineDto[];
}

export class AddStockAdjustmentItemDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  actualQuantity!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class UpdateStockAdjustmentDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  reason?: string;

  @ApiPropertyOptional({ type: 'integer' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  version?: number;

  @ApiPropertyOptional({ type: () => Lines.AdjustmentLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.AdjustmentLineDto)
  items?: Lines.AdjustmentLineDto[];
}

export class ApproveStockAdjustmentDto {
  @ApiProperty({ type: 'integer' })
  @IsInt()
  @Min(0)
  version!: number;
}

export class UpdateStockAdjustmentItemDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  actualQuantity?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export {
  CancelWithRestockDto as CancelStockAdjustmentDto,
  EmptyActionDto as ConfirmStockAdjustmentDto,
  EmptyActionDto as PostStockAdjustmentDto,
  EmptyActionDto as RemoveStockAdjustmentItemDto,
} from '../../../common/dto/action.dto.js';
