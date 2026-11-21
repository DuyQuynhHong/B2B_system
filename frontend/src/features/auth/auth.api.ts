import { apiClient } from '@/lib/api/client';
import { normalizeApiError } from '@/lib/api/api-error';
import { apiEndpoints } from '@/lib/api/endpoints';
import type { AuthSession, AuthUser } from '@/lib/api/types';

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
      { retryAuth: false },
    );

    return response.data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function getCurrentUser(): Promise<AuthUser> {
  try {
    const response = await apiClient.get<{ success: true; data: AuthUser }>(apiEndpoints.auth.me);

    return response.data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function register(input: RegisterInput): Promise<string> {
  try {
    const { confirmPassword: _confirmPassword, ...body } = input;
    const payload = { ...body, phone: body.phone || undefined };
    const response = await apiClient.post<{ success: true; data: AuthSession }>(
      apiEndpoints.auth.register,
      payload,
      {
        retryAuth: false,
      },
    );

    return response.data.user.fullName;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function logout(): Promise<string> {
  try {
    const response = await apiClient.post<{ success: true; data: { loggedOut: boolean } }>(
      apiEndpoints.auth.logout,
      undefined,
      { retryAuth: false },
    );

    return response.data.loggedOut ? 'Đã đăng xuất.' : 'Không thể đăng xuất.';
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function changePassword(input: ChangePasswordInput): Promise<string> {
  try {
    const { confirmPassword: _confirmPassword, ...body } = input;
    const response = await apiClient.post<{ success: true; data: { passwordChanged: boolean } }>(
      apiEndpoints.auth.changePassword,
      body,
      {
        retryAuth: false,
      },
    );

    return response.data.passwordChanged ? 'Đã đổi mật khẩu.' : 'Không thể đổi mật khẩu.';
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<string> {
  try {
    const response = await apiClient.post<{ success: true; data: { accepted: boolean } }>(
      apiEndpoints.auth.forgotPassword,
      input,
      {
        retryAuth: false,
      },
    );

    return response.data.accepted ? 'Yêu cầu đã được tiếp nhận.' : 'Không thể tiếp nhận yêu cầu.';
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
    const response = await apiClient.post<{ success: true; data: { passwordChanged: boolean } }>(
      apiEndpoints.auth.resetPassword(token),
      { token, newPassword: input.newPassword },
      { retryAuth: false },
    );

    return response.data.passwordChanged ? 'Đã đặt lại mật khẩu.' : 'Không thể đặt lại mật khẩu.';
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}
