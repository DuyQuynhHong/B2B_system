import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';

const COST_FIELDS = new Set([
  'purchasePrice',
  'averageCost',
  'unitCost',
  'requestedUnitCost',
  'costPrice',
  'stockValue',
  'salesCost',
  'recoveredCost',
]);

const PROFIT_FIELDS = new Set(['profit', 'grossProfit', 'netProfit', 'profitMargin']);

const SECRET_FIELDS = new Set(['passwordHash', 'accessTokenHash', 'refreshTokenHash', 'tokenHash']);

@Injectable()
export class DataVisibilityService {
  canRead(field: string, permissions: readonly string[]) {
    if (SECRET_FIELDS.has(field)) {
      return false;
    }

    if (COST_FIELDS.has(field)) {
      return permissions.includes('data.cost.read');
    }

    if (PROFIT_FIELDS.has(field)) {
      return permissions.includes('data.profit.read');
    }

    return true;
  }

  project<T>(value: T, permissions: readonly string[]): T {
    if (Array.isArray(value)) {
      return value.map((item) => this.project(item, permissions)) as T;
    }

    if (!value || typeof value !== 'object') {
      return value;
    }

    // Preserve actual scalar values while also filtering DTO/class instances.
    if (value instanceof Date || Prisma.Decimal.isDecimal(value) || Buffer.isBuffer(value)) {
      return value;
    }

    return Object.fromEntries(
      Object.entries(value)
        .filter(([field]) => this.canRead(field, permissions))
        .map(([field, child]) => [field, this.project(child, permissions)]),
    ) as T;
  }
}
