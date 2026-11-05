import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsDateString, Matches } from 'class-validator';

export const trimImportOrderString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// PostgreSQL date fields use a calendar date, without a client timezone.
export const IsOrderDate = () =>
  applyDecorators(
    Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/, {
      message: '$property must use YYYY-MM-DD with a year from 0001 to 9999',
    }),
    IsDateString({ strict: true }),
  );

export const QUANTITY_PATTERN = /^(?=.*[1-9])\d{1,15}(?:\.\d{1,3})?$/;

export const UNIT_PRICE_PATTERN = /^\d{1,15}(?:\.\d{1,4})?$/;

export const TrimOrderString = () => Transform(trimImportOrderString);
