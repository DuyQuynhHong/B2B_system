import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class ImportCustomersDto {
  @ApiPropertyOptional({ type: () => CreateCustomerDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => CreateCustomerDto)
  rows?: CreateCustomerDto[];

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

  @ApiPropertyOptional({ maxLength: 30, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ maxLength: 254, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;
}

export class CreateCustomerDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  homeBranchId?: string | null;

  @ApiPropertyOptional({ enum: ['MALE', 'FEMALE', 'OTHER'], nullable: true })
  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  gender?: string | null;

  @ApiPropertyOptional({ type: 'string', format: 'date', nullable: true })
  @IsOptional()
  @IsDateString({ strict: true })
  birthDate?: string | null;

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

  @ApiPropertyOptional({ maxLength: 30, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ maxLength: 254, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;
}

export class UpdateCustomerDto extends PartialType(
  PickType(CreateCustomerDto, [
    'code',
    'name',
    'phone',
    'email',
    'address',
    'gender',
    'birthDate',
    'homeBranchId',
  ] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateCustomerStatusDto } from '../../../common/dto/action.dto.js';
