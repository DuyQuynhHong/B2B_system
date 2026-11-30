import { isEmail, isISO8601, isUUID } from 'class-validator';
import { Prisma } from '../../../generated/prisma/client.js';
import { badRequest } from '../../common/http-errors.js';
import { MODEL_METADATA } from './model-metadata.js';
import type { FieldMetadata, Input, Row } from './retail.types.js';

export function invalid(message: string): never {
  throw badRequest('VALIDATION_ERROR', message);
}

export function object(value: unknown): Input {
  if (value === undefined || value === null) {
    return {};
  }

  if (typeof value !== 'object' || Array.isArray(value)) {
    return invalid('Body must be an object');
  }

  return value as Input;
}

export function text(row: Row, field: string): string {
  return typeof row[field] === 'string' ? (row[field] as string) : invalid(`${field} is required`);
}

export function uuid(value: unknown, field = 'id'): string {
  return typeof value === 'string' && isUUID(value) ? value : invalid(`${field} must be a UUID`);
}

export function decimal(value: unknown = 0): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) {
    return value;
  }

  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    (typeof value === 'number' && !Number.isSafeInteger(value)) ||
    !/^-?\d{1,16}(?:\.\d{1,4})?$/.test(String(value))
  ) {
    return invalid('Money and quantity must be finite decimal strings (maximum 4 decimal places)');
  }

  return new Prisma.Decimal(value);
}

export const money = (value: unknown = 0) => decimal(value).toDecimalPlaces(4);

export const sum = (rows: Row[], field: string) =>
  rows.reduce((total, row) => total.plus(decimal(row[field] ?? 0)), decimal(0));

export function positive(value: unknown, field: string) {
  const number = decimal(value);

  if (number.lte(0)) {
    return invalid(`${field} must be greater than zero`);
  }

  return number;
}

export function allow(body: Input, fields: readonly string[]) {
  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) {
      invalid(`Unexpected field: ${field}`);
    }
  }
}

export function requiredString(body: Input, field: string, maximum = 200) {
  const value = body[field];

  if (typeof value !== 'string' || !value.trim() || value.length > maximum) {
    return invalid(`${field} must contain 1 to ${maximum} characters`);
  }

  return value.trim();
}

export function timestamp(value: unknown, field: string): Date {
  if (
    typeof value !== 'string' ||
    !isISO8601(value, { strict: true }) ||
    !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  ) {
    return invalid(`${field} must be an ISO timestamp with timezone`);
  }

  return new Date(value);
}

function fieldValue(name: string, value: unknown, meta: FieldMetadata): unknown {
  if (value === null) {
    return meta.nullable ? null : invalid(`${name} cannot be null`);
  }

  if (meta.array) {
    if (
      !Array.isArray(value) ||
      value.length > 100 ||
      !value.every((entry) => typeof entry === 'string')
    ) {
      return invalid(`${name} must be an array of at most 100 strings`);
    }

    return value;
  }

  if (meta.values) {
    return typeof value === 'string' && meta.values.includes(value)
      ? value
      : invalid(`Invalid ${name}`);
  }

  if (meta.uuid) {
    return uuid(value, name);
  }

  if (meta.type === 'Decimal') {
    const number = decimal(value);
    const quantity = /quantity|reorder/i.test(name);

    if (quantity && number.decimalPlaces() > 3) {
      return invalid(`${name} allows at most 3 decimal places`);
    }

    if (number.lt(0) && name !== 'systemQuantity') {
      return invalid(`${name} cannot be negative`);
    }

    if (/taxRate/i.test(name) && number.gt(100)) {
      return invalid(`${name} cannot exceed 100`);
    }

    return number;
  }

  if (meta.type === 'Int') {
    return typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= 2147483647
      ? value
      : invalid(`${name} must be a non-negative integer`);
  }

  if (meta.type === 'Boolean') {
    return typeof value === 'boolean' ? value : invalid(`${name} must be boolean`);
  }

  if (meta.type === 'Json') {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return invalid(`${name} must be valid JSON`);
    }
  }

  if (meta.type === 'DateTime') {
    if (meta.date) {
      return typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        isISO8601(value, { strict: true })
        ? new Date(`${value}T00:00:00.000Z`)
        : invalid(`${name} must use YYYY-MM-DD`);
    }

    return timestamp(value, name);
  }

  if (meta.type === 'String') {
    if (
      typeof value !== 'string' ||
      value.length > (meta.max ?? 10000) ||
      (!value.trim() && !meta.nullable)
    ) {
      return invalid(`Invalid ${name}`);
    }

    if (name === 'email' && !isEmail(value)) {
      return invalid('Invalid email');
    }

    return name === 'email' || name === 'username' ? value.trim().toLowerCase() : value.trim();
  }

  return invalid(`Unsupported input field ${name}`);
}

export function validate(
  model: string,
  body: Input,
  fields: readonly string[],
  required: readonly string[] = [],
) {
  allow(body, fields);
  const result: Input = {};

  for (const key of required) {
    if (body[key] === undefined || body[key] === null) {
      invalid(`${key} is required`);
    }
  }

  for (const [name, value] of Object.entries(body)) {
    const meta = MODEL_METADATA[model]?.fields[name];

    if (!meta) {
      return invalid(`Unknown ${model} field ${name}`);
    }

    if (
      model === 'SubscriptionPlan' &&
      ['maxBranches', 'maxWarehouses', 'maxProducts', 'maxEmployees'].includes(name) &&
      value === -1
    ) {
      result[name] = -1;
      continue;
    }

    result[name] = fieldValue(name, value, meta);
  }

  return result;
}
