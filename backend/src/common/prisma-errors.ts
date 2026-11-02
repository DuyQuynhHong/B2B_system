import { Prisma } from '../../generated/prisma/client.js';

export function isPrismaError(error: unknown, code?: string): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && (code === undefined || error.code === code);
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function constraintText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string').join(' ');
  const constraint = record(value);
  return [constraint.fields, constraint.index].map(item =>
    typeof item === 'string' ? item : Array.isArray(item) ? item.join(' ') : '',
  ).join(' ');
}

// Prisma may expose the constraint directly or through the PostgreSQL driver adapter.
export function prismaErrorConstraint(error: Prisma.PrismaClientKnownRequestError): string {
  const meta = record(error.meta);
  const cause = record(record(meta.driverAdapterError).cause);
  return [meta.target, meta.field_name, meta.constraint, cause.constraint].map(constraintText).join(' ');
}
