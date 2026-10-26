import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { entity_status } from '../../../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const nullableTrim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() || null : value;

export class NamedDto {
  @ApiProperty({ maxLength: 100 }) @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(100)
  name!: string;
}
export class CreateCustomerGroupDto extends NamedDto {
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @Transform(nullableTrim) @IsString()
  description?: string | null;
}
export class UpdateCustomerGroupDto extends PartialType(CreateCustomerGroupDto) { }
export class UpdatePositionDto extends NamedDto { }

export class CreateCustomerDto {
  @ApiProperty({ maxLength: 30 }) @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(30) code!: string;
  @ApiProperty({ maxLength: 200 }) @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
  @ApiPropertyOptional({ maxLength: 10 }) @IsOptional() @Transform(nullableTrim) @IsString() @MaxLength(30) taxCode?: string | null;
  @ApiPropertyOptional({ maxLength: 255 }) @IsOptional() @Transform(nullableTrim) @IsEmail() @MaxLength(255) email?: string | null;
  @ApiPropertyOptional({ maxLength: 20, example: '0912345678' }) @IsOptional() @Transform(nullableTrim)
  @IsString() @IsPhoneNumber('VN') @MaxLength(20) phone?: string | null;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) @IsOptional() @IsUUID('4') customerGroupId?: string | null;
}
export class UpdateCustomerDto extends PartialType(OmitType(CreateCustomerDto, ['code'] as const)) { }
export class CustomerStatusDto {
  @ApiProperty({ enum: entity_status }) @IsEnum(entity_status) status!: entity_status;
}

export class CreateContactDto {
  @ApiProperty({ maxLength: 120 }) @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @ApiPropertyOptional({ maxLength: 20, example: '0912345678' }) @IsOptional() @Transform(nullableTrim)
  @IsString() @IsPhoneNumber('VN') @MaxLength(20) phone?: string | null;
  @ApiPropertyOptional({ maxLength: 255 }) @IsOptional() @Transform(nullableTrim) @IsEmail() @MaxLength(255) email?: string | null;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) @IsOptional() @IsUUID('4') positionId?: string | null;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() isPrimary?: boolean;
}
export class UpdateContactDto extends PartialType(CreateContactDto) { }

export class CreateAddressDto {
  @ApiProperty() @Transform(trim) @IsString() @IsNotEmpty() address!: string;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @Transform(nullableTrim) @IsString() @MaxLength(100) province?: string | null;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @Transform(nullableTrim) @IsString() @MaxLength(100) district?: string | null;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @Transform(nullableTrim) @IsString() @MaxLength(100) ward?: string | null;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() isDefault?: boolean;
}
export class UpdateAddressDto extends PartialType(CreateAddressDto) { }
