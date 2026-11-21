import { Prisma } from '../../../generated/prisma/client.js';
import type { AuthPrincipal } from '../identity/auth.types.js';

export type Row = Record<string, unknown>;

export type Input = Record<string, unknown>;

export type Transaction = Prisma.TransactionClient;

export type Principal = AuthPrincipal;

export interface FieldMetadata {
  type: string;
  nullable: boolean;
  array: boolean;
  default: boolean;
  values?: string[];
  uuid?: boolean;
  max?: number;
  date?: boolean;
}

export interface ModelMetadata {
  key: string;
  fields: Record<string, FieldMetadata>;
  relations: Record<string, { model: string; fields: string[] }>;
}

export interface Delegate {
  findFirst(args: Input): Promise<Row | null>;
  findMany(args: Input): Promise<Row[]>;
  count(args: Input): Promise<number>;
  create(args: Input): Promise<Row>;
  update(args: Input): Promise<Row>;
  updateMany(args: Input): Promise<{ count: number }>;
  deleteMany(args: Input): Promise<{ count: number }>;
  aggregate(args: Input): Promise<Row>;
}

export interface UploadedAsset {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface OperationInput {
  principal: Principal;
  params: Record<string, string>;
  query: Input;
  body: Input;
  file?: UploadedAsset;
}

export interface OperationRequest {
  params?: Record<string, string>;
  query?: object;
  body?: unknown;
  file?: UploadedAsset;
}

export interface OperationOptions {
  write: boolean;
  audit?: { action: string; resource: string; model?: string; resultKey?: string };
  feature?: string;
  platform?: boolean;
  requireSubscription?: boolean;
}
