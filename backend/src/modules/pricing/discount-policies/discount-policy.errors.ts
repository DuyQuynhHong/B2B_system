import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const discountPolicyErrors = {
  DISCOUNT_POLICY_INVALID_PERCENTAGE: [
    HttpStatus.BAD_REQUEST,
    'Percentage discount cannot exceed 100',
  ],
  DISCOUNT_POLICY_INVALID_QUANTITY_RANGE: [
    HttpStatus.BAD_REQUEST,
    'maxQuantity must be greater than or equal to minQuantity',
  ],
  DISCOUNT_POLICY_INVALID_DATE_RANGE: [
    HttpStatus.BAD_REQUEST,
    'endDate must be on or after startDate',
  ],
  DISCOUNT_POLICY_INVALID_STATUS: [
    HttpStatus.CONFLICT,
    'Invalid discount policy status transition',
  ],
  DISCOUNT_POLICY_REFERENCE_CHANGED: [
    HttpStatus.CONFLICT,
    'A referenced group or product changed; reload and retry',
  ],
  DISCOUNT_POLICY_CONCURRENT_MODIFICATION: [
    HttpStatus.CONFLICT,
    'Discount policy changed concurrently; reload and retry',
  ],
  DISCOUNT_POLICY_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Discount policy not found'],
  CUSTOMER_GROUP_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer group not found'],
  PRODUCT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Product not found'],
} as const;

export const discountPolicyError = (code: keyof typeof discountPolicyErrors) => {
  const [status, message] = discountPolicyErrors[code];

  return httpError(status, code, message);
};
