import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { badRequest } from './http-errors.js';
import { PageQueryDto, trimInput } from './request-validation.js';

export class DocumentQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(200)
  keyword?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD or ISO timestamp with timezone' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/)
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD includes the whole Vietnamese business day' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/)
  @IsDateString({ strict: true })
  to?: string;
}

export class DocumentReasonDto {
  @ApiProperty({ maxLength: 2000 })
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason!: string;
}

export class OptionalDocumentReasonDto {
  @ApiPropertyOptional({ maxLength: 2000 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason?: string;
}

export function documentTimestampRange(from?: string, to?: string) {
  const date = (value: string) => new Date(value.length === 10 ? value + 'T00:00:00+07:00' : value);
  const start = from ? date(from) : undefined;
  const end = to ? date(to) : undefined;
  const exclusiveEnd = end && to!.length === 10 ? new Date(end.getTime() + 86400000) : undefined;

  if (start && end && (exclusiveEnd ? start >= exclusiveEnd : start > end)) {
    throw badRequest('INVALID_DATE_RANGE', 'from must be on or before to');
  }

  return {
    ...(start ? { gte: start } : {}),
    ...(exclusiveEnd ? { lt: exclusiveEnd } : end ? { lte: end } : {}),
  };
}
