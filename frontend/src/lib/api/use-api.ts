'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from './client';

interface ApiDataResponse<T> {
  success: true;
  data: T;
}

export function useApiQuery<T>(queryKey: readonly unknown[], path: string) {
  return useQuery({
    queryKey,
    queryFn: async () => {
      const response = await apiClient.get<ApiDataResponse<T>>(path);

      return response.data;
    },
  });
}

export function useApiMutation<TInput, TOutput>(queryKey: readonly unknown[], path: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: TInput) => {
      const response = await apiClient.post<ApiDataResponse<TOutput>>(path, input);

      return response.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });
}
