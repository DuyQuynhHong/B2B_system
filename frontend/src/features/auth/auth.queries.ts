'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AuthSession, AuthUser } from '@/lib/api/types';

import {
  changePassword,
  forgotPassword,
  getCurrentUser,
  login,
  logout,
  resetPassword,
  register,
} from './auth.api';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  RegisterInput,
} from './auth.schema';
import { useAuthStore } from './auth.store';

export const authQueryKeys = {
  all: ['auth'] as const,
  me: () => [...authQueryKeys.all, 'me'] as const,
};

export function useCurrentUserQuery() {
  const hasSession = useAuthStore((state) => Boolean(state.session));

  return useQuery<AuthUser, Error>({
    queryKey: authQueryKeys.me(),
    queryFn: getCurrentUser,
    enabled: hasSession,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((state) => state.setSession);

  return useMutation<AuthSession, Error, LoginInput>({
    mutationFn: login,
    onSuccess: async (session) => {
      queryClient.clear();
      setSession(session);
      queryClient.setQueryData(authQueryKeys.me(), session.user);
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });
}

export function useRegisterMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((state) => state.setSession);

  return useMutation<AuthSession, Error, RegisterInput>({
    meta: { successMessage: 'Đã tạo tài khoản.' },
    mutationFn: register,
    onSuccess: async (session) => {
      queryClient.clear();
      setSession(session);
      queryClient.setQueryData(authQueryKeys.me(), session.user);
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });
}

export function useForgotPasswordMutation() {
  return useMutation<string, Error, ForgotPasswordInput>({
    mutationFn: forgotPassword,
  });
}

interface ResetPasswordVariables {
  token: string;
  input: ResetPasswordInput;
}

export function useResetPasswordMutation() {
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);

  return useMutation<string, Error, ResetPasswordVariables>({
    meta: { successMessage: 'Đã đặt lại mật khẩu.' },
    mutationFn: resetPassword,
    onSuccess: async () => {
      clearSession();
      await queryClient.invalidateQueries({
        queryKey: authQueryKeys.all,
        refetchType: 'none',
      });
      queryClient.removeQueries({ queryKey: authQueryKeys.all });
    },
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);

  return useMutation<string, Error, ChangePasswordInput>({
    meta: { successMessage: 'Đã đổi mật khẩu.' },
    mutationFn: changePassword,
    onSuccess: async () => {
      clearSession();
      await queryClient.invalidateQueries({
        queryKey: authQueryKeys.all,
        refetchType: 'none',
      });
      queryClient.removeQueries({ queryKey: authQueryKeys.all });
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const session = useAuthStore((state) => state.session);
  const clearSession = useAuthStore((state) => state.clearSession);

  return useMutation<string, Error, void>({
    mutationFn: async () => {
      if (!session) {
        return 'Session already cleared';
      }

      return logout();
    },
    onSettled: async () => {
      clearSession();
      queryClient.clear();
    },
  });
}
