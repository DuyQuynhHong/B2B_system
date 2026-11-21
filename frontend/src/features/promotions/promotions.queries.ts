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
    mutationFn: (input: PromotionPayload) => promotionsApi.create(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: promotionKeys.lists() });
    },
  });
}
