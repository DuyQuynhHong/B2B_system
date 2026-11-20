import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

// Keep decimal arithmetic exact while accepting safe integer JSON values.
export function IsDecimalAmount() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value,
    ),
    IsString(),
    Matches(/^-?\d{1,16}(?:\.\d{1,4})?$/, {
      message: '$property must be an exact decimal with at most four decimal places',
    }),
  );
}
