export type Role =
  'ADMIN' | 'MANAGER' | 'SALES' | 'PURCHASING' | 'WAREHOUSE' | 'DELIVERY' | 'ACCOUNTANT';

export interface User {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: Role;
  status: string;
}

export type DataRow = Record<string, unknown>;

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  code?: string;
  details?: string[];
  meta?: PageMeta;
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface FormValues {
  values: Record<string, string>;
  items: { values: Record<string, string> }[];
}

export interface Option {
  value: string;
  label: string;
}

export interface Field {
  key: string;
  label: string;
  kind?:
    | 'text'
    | 'email'
    | 'password'
    | 'date'
    | 'timestamp'
    | 'decimal'
    | 'quantity'
    | 'percent'
    | 'uuid'
    | 'textarea'
    | 'select'
    | 'boolean';
  required?: boolean;
  nullable?: boolean;
  max?: number;
  min?: number;
  validation?: 'vn-phone' | 'pricing-money';
  options?: readonly string[];
  lookup?: string;
  dependsOn?: string;
  fromItems?: string;
  localOnly?: boolean;
  createOnly?: boolean;
  initial?: string;
  hint?: string;
}

export interface FormDefinition {
  fields: Field[];
  items?: Field[];
  itemsOptional?: boolean;
  editItems?: boolean;
}

export interface Action {
  key: string;
  label: string;
  roles: readonly Role[];
  states?: readonly string[];
  fields?: Field[];
  method?: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path?: string;
  description?: string;
  destructive?: boolean;
  form?: FormDefinition;
  ownOnly?: boolean;
}

export interface Feature {
  key: string;
  title: string;
  singular: string;
  group: string;
  endpoint: string;
  roles: readonly Role[];
  columns: string[];
  filters?: Field[];
  keyword?: boolean;
  detail?: boolean;
  singleton?: boolean;
  report?: boolean;
  createRoles?: readonly Role[];
  editRoles?: readonly Role[];
  editStates?: readonly string[];
  form?: FormDefinition;
  actions?: Action[];
  help?: string;
  tool?: boolean;
}
