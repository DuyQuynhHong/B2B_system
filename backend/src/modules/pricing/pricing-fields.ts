// Match PostgreSQL numeric(18, 3) quantities and numeric(19, 4) amounts.
export const QUANTITY_PATTERN = /^(?=.*[1-9])\d{1,15}(?:\.\d{1,3})?$/;

export const MONEY_PATTERN = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/;

export const DATE_PATTERN = /^(?!0000)\d{4}-(0[1-9]|1[0-2])-([12]\d|0[1-9]|3[01])$/;

export const QUANTITY_MESSAGE =
  '$property must be a positive decimal string with at most 15 integer digits and 3 decimal places';

export const MONEY_MESSAGE =
  '$property must be a non-negative decimal string with at most 15 integer digits and 4 decimal places';

export const DATE_MESSAGE = '$property must use YYYY-MM-DD with a year from 0001 to 9999';
