import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

export class SubscribeDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  planId!: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  method!: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  referenceNo?: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  idempotencyKey!: string;
}

export class CancelSubscriptionDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  reason?: string;

  @ApiPropertyOptional({ type: 'boolean' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  immediate?: boolean;
}

export class RenewSubscriptionDto {
  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  method!: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  referenceNo?: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  idempotencyKey!: string;
}
