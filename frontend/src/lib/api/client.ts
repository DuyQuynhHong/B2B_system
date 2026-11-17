import { ApiError, isRecord, parseApiError } from './errors';
import type { ApiResponse, QueryParams } from '../types';

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; query?: QueryParams; signal?: AbortSignal } = {},
): Promise<ApiResponse<T>> {
  const query = new URLSearchParams();

  Object.entries(options.query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      query.set(key, String(value));
    }
  });

  let response: Response;

  try {
    response = await fetch(
      `/api/backend/${path.replace(/^\//, '')}${query.size ? `?${query}` : ''}`,
      {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
        cache: 'no-store',
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }

    throw new ApiError(
      'Không kết nối được hệ thống. Kiểm tra kết nối và thử lại.',
      0,
      'NETWORK_ERROR',
    );
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw parseApiError(payload, response.status);
  }

  if (!isRecord(payload) || payload.success !== true) {
    throw new ApiError('API trả dữ liệu không đúng định dạng.', 502, 'INVALID_RESPONSE');
  }

  const meta = isRecord(payload.meta) ? payload.meta : undefined;

  return {
    success: true,
    data: payload.data as T | undefined,
    message: typeof payload.message === 'string' ? payload.message : undefined,
    meta:
      meta &&
      typeof meta.page === 'number' &&
      typeof meta.limit === 'number' &&
      typeof meta.total === 'number' &&
      typeof meta.totalPages === 'number'
        ? { page: meta.page, limit: meta.limit, total: meta.total, totalPages: meta.totalPages }
        : undefined,
  };
}
