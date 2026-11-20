import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateDeliveryDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  orderId!: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  recipientName!: string;

  @ApiProperty({ maxLength: 30, type: 'string' })
  @IsString()
  @MaxLength(30)
  @IsNotEmpty()
  recipientPhone!: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  deliveryAddress!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class AssignDeliveryDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  assignedTo!: string;
}

export class FailDeliveryDto {
  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(2000)
  @IsNotEmpty()
  reason!: string;
}

export class UpdateDeliveryDto extends PartialType(
  PickType(CreateDeliveryDto, [
    'recipientName',
    'recipientPhone',
    'deliveryAddress',
    'note',
  ] as const),
  { skipNullProperties: false },
) {}

export {
  CancelWithRestockDto as CancelDeliveryDto,
  EmptyActionDto as CompleteDeliveryDto,
  EmptyActionDto as StartDeliveryDto,
  EmptyActionDto as UnassignDeliveryDto,
} from '../../../common/dto/action.dto.js';
