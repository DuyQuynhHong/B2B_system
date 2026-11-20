import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, ValidateIf } from 'class-validator';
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
}
