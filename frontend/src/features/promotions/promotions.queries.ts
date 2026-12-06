'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import type { PromotionPayload } from './promotions.schema';
import { promotionsApi } from './promotions.api';
import type { PromotionListQuery } from './promotions.types';

const promotionKeys = {
  all: ['promotions'] as const,
  lists: () => [...promotionKeys.all, 'list'] as const,
  list: (query: PromotionListQuery) => [...promotionKeys.lists(), query] as const,
};

export function usePromotionsQuery(query: PromotionListQuery) {
  const { branchId, warehouseId } = useWorkspaceLocationFilters();
  const filters = { ...query, branchId };

  return useQuery({
    queryKey: promotionKeys.list(filters),
    queryFn: () => promotionsApi.list(filters),
    enabled: !warehouseId,
  });
}

export function useCreatePromotionMutation() {
  const queryClient = useQueryClient();
  const { branchId } = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã thêm chương trình khuyến mãi.' },
    mutationFn: (input: PromotionPayload) => promotionsApi.create(input, branchId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: promotionKeys.lists() });
    },
  });
}

export function usePromotionDetailQuery(id: string) {
  const { branchId } = useWorkspaceLocationFilters();

  return useQuery({
    queryKey: [...promotionKeys.all, 'detail', id, branchId],
    queryFn: () => promotionsApi.detail(id, branchId),
  });
}

export function usePromotionUsageQuery(id: string, page: number, limit: number, enabled: boolean) {
  const { branchId } = useWorkspaceLocationFilters();

  return useQuery({
    queryKey: [...promotionKeys.all, 'usage', id, page, limit, branchId],
    queryFn: () => promotionsApi.usage(id, page, limit, branchId),
    enabled,
  });
}

export function useUpdatePromotionMutation() {
  const queryClient = useQueryClient();
  const { branchId } = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật chương trình khuyến mãi.' },
    mutationFn: ({ id, input }: { id: string; input: PromotionPayload }) =>
      promotionsApi.update(id, input, branchId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promotionKeys.all }),
  });
}

export function useSetPromotionActiveMutation() {
  const queryClient = useQueryClient();
  const { branchId } = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật trạng thái khuyến mãi.' },
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      promotionsApi.setActive(id, active, branchId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promotionKeys.all }),
  });
}
