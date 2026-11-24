import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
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

export class CreateSupplierDto {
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

  @ApiPropertyOptional({ maxLength: 50, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  taxCode?: string | null;

  @ApiPropertyOptional({ maxLength: 250, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  contactName?: string | null;

  @ApiPropertyOptional({ minLength: 10, maxLength: 11, nullable: true, type: 'string' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @Matches(/^\d{10,11}$/, { message: 'Số điện thoại phải có 10–11 chữ số.' })
  phone?: string | null;

  @ApiPropertyOptional({ maxLength: 254, nullable: true, type: 'string' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsEmail({}, { message: 'Email không hợp lệ.' })
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string', example: '50000000' })
  @IsOptional()
  @Matches(/^\d{1,16}$/, { message: 'creditLimit must be a non-negative whole VND amount' })
  creditLimit?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;
}

export class UpdateSupplierDto extends PartialType(
  PickType(CreateSupplierDto, [
    'code',
    'name',
    'taxCode',
    'contactName',
    'phone',
    'email',
    'creditLimit',
    'address',
  ] as const),
  { skipNullProperties: false },
) {}

export class PaySupplierDebtDto {
  @ApiPropertyOptional({ enum: ['SHOP', 'BRANCH', 'WAREHOUSE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['SHOP', 'BRANCH', 'WAREHOUSE'])
  source?: 'SHOP' | 'BRANCH' | 'WAREHOUSE';

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  warehouseId?: string;

  @ApiProperty({ type: 'string' })
  @Matches(/^\d+(\.\d{1,4})?$/)
  amount!: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  idempotencyKey!: string;

  @ApiPropertyOptional({ maxLength: 2000, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export { EntityStatusUpdateDto as UpdateSupplierStatusDto } from '../../../common/dto/action.dto.js';
