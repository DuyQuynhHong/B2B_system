import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../common/http-errors.js';

const priceListErrors = {
  PRICE_LIST_MULTIPLE_AUDIENCES: [
    HttpStatus.BAD_REQUEST,
    'Specify either customerId or customerGroupId, not both',
  ],
  PRICE_LIST_INVALID_DATE_RANGE: [HttpStatus.BAD_REQUEST, 'endDate must be on or after startDate'],
  PRICE_LIST_DUPLICATE_ITEM: [
    HttpStatus.BAD_REQUEST,
    'Product and minimum quantity tiers must be unique',
  ],
  PRICE_LIST_EMPTY: [
    HttpStatus.CONFLICT,
    'A price list must contain at least one item before activation',
  ],
  PRICE_LIST_INVALID_STATUS: [HttpStatus.CONFLICT, 'Invalid price list status transition'],
  PRICE_LIST_REFERENCE_CHANGED: [
    HttpStatus.CONFLICT,
    'A referenced customer, group, or product changed; reload and retry',
  ],
  PRICE_LIST_CONCURRENT_MODIFICATION: [
    HttpStatus.CONFLICT,
    'Price list changed concurrently; reload and retry',
  ],
  PRICE_LIST_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Price list not found'],
  CUSTOMER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer not found'],
  CUSTOMER_GROUP_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Customer group not found'],
  PRODUCT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'One or more products were not found'],
} as const;

export const priceListError = (code: keyof typeof priceListErrors) => {
  const [status, message] = priceListErrors[code];

  return httpError(status, code, message);
};
