import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { RequestContext } from '../../common/request-context.service.js';
import type { AuthPrincipal } from '../identity/auth.types.js';

const PRIVATE_FIELD = /password|token|secret|authorization|cookie|hash/i;

// Snapshots are bounded and never contain authentication credentials or uploaded bytes.
function snapshot(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (depth > 12) {
    return '[depth limit]';
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Prisma.Decimal.isDecimal(value)) {
    return value.toString();
  }

  if (Buffer.isBuffer(value)) {
    return '[binary omitted]';
  }

  if (typeof value === 'string') {
    return value.startsWith('data:') ? '[asset omitted]' : value.slice(0, 4000);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    const items = value.slice(0, 200).map((item) => snapshot(item, depth + 1));

    return value.length > 200 ? [...items, '[remaining items omitted]'] : items;
  }

  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !PRIVATE_FIELD.test(key))
        .map(([key, item]) => [key, snapshot(item, depth + 1)]),
    );
  }

  return String(value);
}

export interface AuditEvent {
  action: string;
  resource: string;
  resourceId?: string;
  before?: unknown;
  after?: unknown;
  input?: unknown;
}

@Injectable()
export class AuditService {
  constructor(private readonly context: RequestContext) {}

  record(
    transaction: Prisma.TransactionClient,
    principal: Pick<AuthPrincipal, 'businessId' | 'userId' | 'branchId'>,
    event: AuditEvent,
  ) {
    return transaction.auditLog.create({
      data: {
        businessId: principal.businessId,
        actorUserId: principal.userId,
        branchId: principal.branchId,
        action: event.action,
        resource: event.resource,
        resourceId: event.resourceId,
        requestId: this.context.requestId,
        before: snapshot(event.before) ?? Prisma.JsonNull,
        after: snapshot(event.after) ?? Prisma.JsonNull,
        input: snapshot(event.input) ?? Prisma.JsonNull,
      },
    });
  }
}
