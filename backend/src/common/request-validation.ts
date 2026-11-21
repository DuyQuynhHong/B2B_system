import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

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
