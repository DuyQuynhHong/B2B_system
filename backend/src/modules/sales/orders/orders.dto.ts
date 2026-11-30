import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsDateString,
  IsIn,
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

export class NewOrderCustomerDto {
  @ApiPropertyOptional({ maxLength: 250, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  name?: string;

  @ApiPropertyOptional({ maxLength: 30, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ enum: ['MALE', 'FEMALE', 'OTHER'], type: 'string' })
  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  gender?: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsOptional()
  @IsString()
  address?: string;
}

export class OrderDeliveryDetailsDto {
  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  recipientName!: string;

  @ApiProperty({ maxLength: 30, type: 'string' })
  @IsString()
  @MaxLength(30)
  recipientPhone!: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  deliveryAddress!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  assignedTo?: string | null;
}

export class CreateOrderDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  responsibleId?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  sellerId?: string | null;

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

  @ApiPropertyOptional({ enum: ['DELIVERY', 'PICKUP'], type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['DELIVERY', 'PICKUP'])
  fulfillmentType?: 'DELIVERY' | 'PICKUP';

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  shippingFee?: string;

  @ApiPropertyOptional({ format: 'date-time', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  scheduledAt?: string;

  @ApiPropertyOptional({ type: () => NewOrderCustomerDto })
  @ValidateIf((_object, value) => value !== undefined)
  @ValidateNested()
  @Type(() => NewOrderCustomerDto)
  newCustomer?: NewOrderCustomerDto;

  @ApiPropertyOptional({ type: () => OrderDeliveryDetailsDto })
  @ValidateIf((_object, value) => value !== undefined)
  @ValidateNested()
  @Type(() => OrderDeliveryDetailsDto)
  deliveryDetails?: OrderDeliveryDetailsDto;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  depositAmount?: string;

  @ApiPropertyOptional({ enum: Object.values(Enums.PaymentMethod), type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.PaymentMethod)
  depositMethod?: Enums.PaymentMethod;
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
} from '../../../common/dto/action.dto.js';

export class StartPackingDto {
  @ApiPropertyOptional({ maxLength: 500, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
