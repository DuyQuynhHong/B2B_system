import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimSupplierString } from '../trim-supplier-string.transform.js';

export class CreateSupplierDto {
  @ApiProperty({ maxLength: 30 })
  @Transform(trimSupplierString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trimSupplierString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 30 })
  @IsOptional()
  @Transform(trimSupplierString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  taxCode?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @IsOptional()
  @Transform(trimSupplierString)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 20 })
  @IsOptional()
  @Transform(trimSupplierString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(trimSupplierString)
  @IsString()
  @IsNotEmpty()
  address?: string | null;
}
