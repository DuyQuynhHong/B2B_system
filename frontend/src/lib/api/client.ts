import { env } from '@/lib/env';

import { ApiError, createApiError, isApiErrorBody } from './api-error';
import { apiEndpoints } from './endpoints';
import type { ApiSuccess, AuthSession } from './types';

interface AuthSessionManager {
  getSession: () => AuthSession | null;
  setSession: (session: AuthSession) => void;
  clearSession: () => void;
}

interface RequestOptions {
  body?: unknown;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST';
  retryAuth?: boolean;
  baseUrl?: string;
}

let authSessionManager: AuthSessionManager | null = null;
let refreshPromise: Promise<AuthSession> | null = null;

export function registerAuthSessionManager(manager: AuthSessionManager): () => void {
  authSessionManager = manager;

  return () => {
    if (authSessionManager === manager) {
      authSessionManager = null;
    }
  };
}

async function parseResponse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (isApiErrorBody(body)) {
      throw createApiError(body);
    }

    throw new ApiError(
      'Máy chủ không thể xử lý yêu cầu. Vui lòng thử lại.',
      'HTTP_ERROR',
      response.status,
    );
  }

  return body as T;
}

async function refreshSession(refreshToken: string): Promise<AuthSession> {
  const response = await fetch(`${env.apiUrl}${apiEndpoints.auth.refresh}`, {
    body: JSON.stringify({ refreshToken }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  const result = await parseResponse<ApiSuccess<AuthSession>>(response);

  return result.data;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const session = authSessionManager?.getSession();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const response = await fetch(`${options.baseUrl ?? env.apiUrl}${path}`, {
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    headers,
    method: options.method ?? 'GET',
  });
  const isPublicAuthRequest =
    path === apiEndpoints.auth.login ||
    path === apiEndpoints.auth.forgotPassword ||
    path.startsWith('/auth/reset-password/');

  if (response.status !== 401 || options.retryAuth === false || isPublicAuthRequest || !session) {
    return parseResponse<T>(response);
  }

  try {
    refreshPromise ??= refreshSession(session.refreshToken).finally(() => {
      refreshPromise = null;
    });

    const refreshedSession = await refreshPromise;

    authSessionManager?.setSession(refreshedSession);

    return request<T>(path, { ...options, retryAuth: false });
  } catch (error: unknown) {
    authSessionManager?.clearSession();

    throw error;
  }
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>(path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, body, method: 'POST' }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, body, method: 'PATCH' }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'DELETE' }),
};
