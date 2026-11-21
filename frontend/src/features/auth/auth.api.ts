import { apiClient } from '@/lib/api/client';
import { normalizeApiError } from '@/lib/api/api-error';
import { apiEndpoints } from '@/lib/api/endpoints';
import { env } from '@/lib/env';
import type { ApiMessageSuccess, AuthSession, AuthUser } from '@/lib/api/types';

import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.schema';

export async function login(input: LoginInput): Promise<AuthSession> {
  try {
    const response = await apiClient.post<{ success: true; data: AuthSession }>(
      apiEndpoints.auth.login,
      input,
      { baseUrl: env.mockApiUrl, retryAuth: false },
    );

    return response.data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function getCurrentUser(): Promise<AuthUser> {
  try {
    const response = await apiClient.get<{ success: true; data: AuthUser }>(apiEndpoints.auth.me, {
      baseUrl: env.mockApiUrl,
      retryAuth: false,
    });

    return response.data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function register(input: RegisterInput): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(apiEndpoints.auth.register, input, {
      baseUrl: env.mockApiUrl,
      retryAuth: false,
    });

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function logout(refreshToken: string): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(
      apiEndpoints.auth.logout,
      { refreshToken },
      { baseUrl: env.mockApiUrl, retryAuth: false },
    );

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function changePassword(input: ChangePasswordInput): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(
      apiEndpoints.auth.changePassword,
      input,
      {
        baseUrl: env.mockApiUrl,
        retryAuth: false,
      },
    );

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(
      apiEndpoints.auth.forgotPassword,
      input,
      {
        baseUrl: env.mockApiUrl,
        retryAuth: false,
      },
    );

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

interface ResetPasswordRequest {
  token: string;
  input: ResetPasswordInput;
}

export async function resetPassword({ token, input }: ResetPasswordRequest): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(
      apiEndpoints.auth.resetPassword(token),
      { token, newPassword: input.newPassword },
      { baseUrl: env.mockApiUrl, retryAuth: false },
    );

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}
