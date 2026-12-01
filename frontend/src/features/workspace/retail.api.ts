import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';

export interface RetailRecord {
  id: string;
  [key: string]: unknown;
}

export interface RetailPage {
  data: RetailRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export function resourcePath(resource: string, id?: string): string {
  return id ? `/${resource}/${encodeURIComponent(id)}` : `/${resource}`;
}

function queryString(query: Record<string, string | number | undefined>) {
  const parameters = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      parameters.set(key, String(value));
    }
  }

  return parameters.size ? `?${parameters}` : '';
}

export async function listResource(
  resource: string,
  query: Record<string, string | number | undefined> = {},
): Promise<RetailPage> {
  const filters = resource === 'customers' ? { excludeWalkIn: 'true', ...query } : query;
  const response = await apiClient.get<
    ApiSuccess<RetailRecord[] | RetailPage> & { meta?: RetailPage['meta'] }
  >(`${resourcePath(resource)}${queryString(filters)}`);
  const payload = response.data;

  if (Array.isArray(payload)) {
    return {
      data: payload,
      meta: response.meta ?? {
        page: Number(query.page ?? 1),
        limit: Number(query.limit ?? payload.length),
        total: payload.length,
        totalPages: 1,
      },
    };
  }

  return payload;
}

export function exportResource(
  resource: string,
  query: Record<string, string | number | undefined> = {},
) {
  return apiClient.get<Blob>(`${resourcePath(resource)}/export${queryString(query)}`, {
    responseType: 'blob',
  });
}

export function importResource(resource: string, body: FormData) {
  return apiClient.postForm<ApiSuccess<unknown>>(`${resourcePath(resource)}/import`, body);
}

export async function getResource<T>(path: string): Promise<T> {
  const response = await apiClient.get<ApiSuccess<T>>(path);

  return response.data;
}

export async function replaceResource<T>(path: string, body: unknown): Promise<T> {
  const response = await apiClient.put<ApiSuccess<T>>(path, body);

  return response.data;
}

export async function createResource(resource: string, body: unknown): Promise<RetailRecord> {
  const response = await apiClient.post<ApiSuccess<RetailRecord>>(resourcePath(resource), body);

  return response.data;
}

export async function updateResource(
  resource: string,
  id: string,
  body: unknown,
): Promise<RetailRecord> {
  const response = await apiClient.patch<ApiSuccess<RetailRecord>>(
    resourcePath(resource, id),
    body,
  );

  return response.data;
}

export async function deleteResource(resource: string, id: string): Promise<RetailRecord> {
  const response = await apiClient.delete<ApiSuccess<RetailRecord>>(resourcePath(resource, id));

  return response.data;
}

export async function postResourceAction<T = unknown>(path: string, body?: unknown): Promise<T> {
  const response = await apiClient.post<ApiSuccess<T>>(path, body);

  return response.data;
}

export async function updateResourceAction(path: string, body?: unknown): Promise<unknown> {
  const response = await apiClient.patch<ApiSuccess<unknown>>(path, body);

  return response.data;
}
