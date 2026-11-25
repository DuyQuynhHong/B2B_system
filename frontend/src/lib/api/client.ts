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
  responseType?: 'blob' | 'text';
  body?: unknown;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';
  retryAuth?: boolean;
}

let authSessionManager: AuthSessionManager | null = null;
let refreshPromise: Promise<AuthSession> | null = null;

function apiBaseUrl(): string {
  return typeof window === 'undefined' ? env.apiUrl : `${window.location.origin}/api/v1`;
}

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
  const response = await fetch(`${apiBaseUrl()}${apiEndpoints.auth.refresh}`, {
    body: JSON.stringify({ refreshToken }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  const result = await parseResponse<ApiSuccess<AuthSession>>(response);

  return result.data;
}

function getRefreshPromise(refreshToken: string): Promise<AuthSession> {
  refreshPromise ??= refreshSession(refreshToken).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function refreshAuthSession(): Promise<AuthSession> {
  const session = authSessionManager?.getSession();

  if (!session?.refreshToken) {
    throw new ApiError('Phiên đăng nhập không còn hợp lệ.', 'INVALID_REFRESH_TOKEN', 401);
  }

  const refreshedSession = await getRefreshPromise(session.refreshToken);

  authSessionManager?.setSession(refreshedSession);

  return refreshedSession;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const session = authSessionManager?.getSession();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {};

  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    body:
      options.body === undefined
        ? undefined
        : isFormData
          ? (options.body as FormData)
          : JSON.stringify(options.body),
    headers,
    method: options.method ?? 'GET',
  });
  const isPublicAuthRequest =
    path === apiEndpoints.auth.login ||
    path === apiEndpoints.auth.register ||
    path === apiEndpoints.auth.forgotPassword ||
    path.startsWith('/auth/reset-password/');

  if (response.status !== 401 || options.retryAuth === false || isPublicAuthRequest || !session) {
    if (response.ok && options.responseType === 'blob') {
      return (await response.blob()) as T;
    }

    if (response.ok && options.responseType === 'text') {
      return (await response.text()) as T;
    }

    return parseResponse<T>(response);
  }

  try {
    await refreshAuthSession();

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
  postForm: <T>(path: string, body: FormData, options?: RequestOptions) =>
    request<T>(path, { ...options, body, method: 'POST' }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, body, method: 'PUT' }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, body, method: 'PATCH' }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'DELETE' }),
};
