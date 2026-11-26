import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimInput } from '../../common/request-validation.js';

export class UpdateBusinessDto {
  @ApiPropertyOptional({ type: String, maxLength: 200 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimInput)
  @IsString()
  @Length(1, 200)
  name?: string;

  @ApiPropertyOptional({ type: String, maxLength: 50, nullable: true })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @Length(1, 50)
  taxCode?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsString()
  address?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/)
  @MaxLength(7_000_000)
  logoDataUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  bankAccountNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  bankAccountHolder?: string | null;
}
