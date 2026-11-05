import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export function IsAccountPassword() {
  return applyDecorators(
    IsString(),
    MinLength(12),
    MaxLength(128),
    Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/s, {
      message: '$property must contain a lowercase letter, an uppercase letter and a number',
    }),
  );
}
