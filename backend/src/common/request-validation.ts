import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsString, Matches, Max, Min } from 'class-validator';

export class PageQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1, maximum: 1_000_000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1;

  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export const trimInput = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const IsCalendarDate = () =>
  applyDecorators(
    Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/, {
      message: '$property must use YYYY-MM-DD with a year from 0001 to 9999',
    }),
    IsDateString({ strict: true }),
  );

export const IsPositiveQuantity = () =>
  applyDecorators(
    IsString(),
    Matches(/^(?=.*[1-9])\d{1,15}(?:\.\d{1,3})?$/, {
      message:
        '$property must be a positive decimal string with at most 15 integer digits and 3 decimal places',
    }),
  );

export const calendarDate = (value: string) => new Date(value + 'T00:00:00.000Z');

// Business dates are Vietnamese calendar days; timestamps are still stored in UTC.
export const businessDate = (instant = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find((value) => value.type === type)!.value;

  return calendarDate(`${part('year')}-${part('month')}-${part('day')}`);
};

export const IsTimestamp = () =>
  applyDecorators(
    Matches(/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/, {
      message: '$property must be an ISO timestamp with seconds and a timezone',
    }),
    IsDateString({ strict: true }),
  );

export const uuidKey = (item: { productId?: unknown } | null) =>
  typeof item?.productId === 'string' ? item.productId.toLowerCase() : item?.productId;

export class EmptyActionDto {}
