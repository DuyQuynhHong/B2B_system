import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';
import * as Lines from '../../../common/dto/document-lines.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreateOrderDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  customerId?: string | null;

  @ApiPropertyOptional({ enum: ['POS', 'DELIVERY'], type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.OrderChannel)
  channel?: Enums.OrderChannel;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ type: () => Lines.OrderLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.OrderLineDto)
  items?: Lines.OrderLineDto[];

  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'], nullable: true, type: 'string' })
  @IsOptional()
  @IsEnum(Enums.DiscountType)
  discountType?: Enums.DiscountType | null;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountValue?: string;
}

export class UpdateOrderDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  customerId?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'], nullable: true, type: 'string' })
  @IsOptional()
  @IsEnum(Enums.DiscountType)
  discountType?: Enums.DiscountType | null;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountValue?: string;

  @ApiPropertyOptional({ type: () => Lines.OrderLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.OrderLineDto)
  items?: Lines.OrderLineDto[];

  @ApiPropertyOptional({ type: 'integer' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  version?: number;
}

export {
  CancelWithRestockDto as CancelOrderDto,
  EmptyActionDto as CompleteOrderDto,
  EmptyActionDto as ConfirmOrderDto,
  EmptyActionDto as MarkReadyToDeliverDto,
  EmptyActionDto as StartPackingDto,
} from '../../../common/dto/action.dto.js';
