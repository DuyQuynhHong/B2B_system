import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const pricingResolveErrors = {
  PRICING_CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found or inactive'],
  PRICING_PRODUCT_NOT_FOUND: [
    HttpStatus.NOT_FOUND,
    'One or more products were not found or inactive',
  ],
  PRICING_DUPLICATE_PRODUCT: [
    HttpStatus.BAD_REQUEST,
    'A product may appear only once per pricing request',
  ],
} as const;

export const pricingResolveError = (code: keyof typeof pricingResolveErrors) => {
  const [status, message] = pricingResolveErrors[code];

  return httpError(status, code, message);
};
