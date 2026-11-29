'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { PromotionPayload } from './promotions.schema';
import { promotionsApi } from './promotions.api';
import type { PromotionListQuery } from './promotions.types';

const promotionKeys = {
  all: ['promotions'] as const,
  lists: () => [...promotionKeys.all, 'list'] as const,
  list: (query: PromotionListQuery) => [...promotionKeys.lists(), query] as const,
};

export function usePromotionsQuery(query: PromotionListQuery) {
  return useQuery({
    queryKey: promotionKeys.list(query),
    queryFn: () => promotionsApi.list(query),
  });
}

export function useCreatePromotionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã thêm chương trình khuyến mãi.' },
    mutationFn: (input: PromotionPayload) => promotionsApi.create(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: promotionKeys.lists() });
    },
  });
}

export function usePromotionDetailQuery(id: string) {
  return useQuery({
    queryKey: [...promotionKeys.all, 'detail', id],
    queryFn: () => promotionsApi.detail(id),
  });
}

export function usePromotionUsageQuery(id: string, page: number, limit: number, enabled: boolean) {
  return useQuery({
    queryKey: [...promotionKeys.all, 'usage', id, page, limit],
    queryFn: () => promotionsApi.usage(id, page, limit),
    enabled,
  });
}

export function useUpdatePromotionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật chương trình khuyến mãi.' },
    mutationFn: ({ id, input }: { id: string; input: PromotionPayload }) =>
      promotionsApi.update(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promotionKeys.all }),
  });
}

export function useSetPromotionActiveMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật trạng thái khuyến mãi.' },
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      promotionsApi.setActive(id, active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promotionKeys.all }),
  });
}
