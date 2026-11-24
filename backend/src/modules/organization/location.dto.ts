import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimInput } from '../../common/request-validation.js';

export class LocationDto {
  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @ApiPropertyOptional({ minLength: 10, maxLength: 11, nullable: true, type: 'string' })
  @IsOptional()
  @Transform(trimInput)
  @Matches(/^[0-9]{10,11}$/, { message: 'Số điện thoại phải có 10–11 chữ số.' })
  phone?: string | null;

  @ApiPropertyOptional({ maxLength: 254, nullable: true, type: 'string' })
  @IsOptional()
  @Transform(trimInput)
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: 'ACTIVE' | 'INACTIVE';

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  defaultDamagedWarehouseId?: string | null;
}
