'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import { env } from '@/lib/env';

interface MockApiResponse<T> {
  success: true;
  data: T;
}

export function useMockApiQuery<T>(queryKey: readonly unknown[], path: string) {
  return useQuery({
    queryKey,
    queryFn: async () => {
      const response = await apiClient.get<MockApiResponse<T>>(path, {
        baseUrl: env.mockApiUrl,
        retryAuth: false,
      });

      return response.data;
    },
  });
}

export function useMockApiMutation<TInput, TOutput>(queryKey: readonly unknown[], path: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: TInput) => {
      const response = await apiClient.post<MockApiResponse<TOutput>>(path, input, {
        baseUrl: env.mockApiUrl,
        retryAuth: false,
      });

      return response.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });
}
