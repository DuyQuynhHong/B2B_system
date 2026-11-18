import { apiClient } from '@/lib/api/client';
import { normalizeApiError } from '@/lib/api/api-error';
import { apiEndpoints } from '@/lib/api/endpoints';
import type { ApiMessageSuccess, ApiSuccess, AuthSession, AuthUser } from '@/lib/api/types';

import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
} from './auth.schema';

export async function login(input: LoginInput): Promise<AuthSession> {
  try {
    const response = await apiClient.post<ApiSuccess<AuthSession>>(apiEndpoints.auth.login, input);

    return response.data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function getCurrentUser(): Promise<AuthUser> {
  try {
    const response = await apiClient.get<ApiSuccess<AuthUser>>(apiEndpoints.auth.me);

    return response.data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function logout(refreshToken: string): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(apiEndpoints.auth.logout, {
      refreshToken,
    });

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function changePassword(input: ChangePasswordInput): Promise<string> {
  try {
    const response = await apiClient.post<ApiMessageSuccess>(apiEndpoints.auth.changePassword, {
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
    });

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
      {
        token,
        newPassword: input.newPassword,
      },
    );

    return response.message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}
