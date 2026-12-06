import { normalizeApiError } from '@/lib/api/api-error';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';

import type { PromotionPayload } from './promotions.schema';
import type {
  Promotion,
  PromotionDetail,
  PromotionListQuery,
  PromotionPage,
  PromotionUsage,
} from './promotions.types';

interface ApiPageSuccess<T> {
  success: true;
  data: T[];
  meta: PromotionPage['meta'];
}

function withQuery(path: string, query: PromotionListQuery): string {
  const parameters = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      parameters.set(key, String(value));
    }
  });

  return parameters.size ? `${path}?${parameters}` : path;
}

function scopedPath(path: string, branchId?: string) {
  return branchId ? `${path}?branchId=${encodeURIComponent(branchId)}` : path;
}

export const promotionsApi = {
  list: async (query: PromotionListQuery): Promise<PromotionPage> => {
    try {
      const response = await apiClient.get<ApiPageSuccess<Promotion>>(
        withQuery('/promotions', query),
      );

      return { data: response.data, meta: response.meta };
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  create: async (input: PromotionPayload, branchId?: string): Promise<Promotion> => {
    try {
      return (
        await apiClient.post<ApiSuccess<Promotion>>(scopedPath('/promotions', branchId), input)
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  detail: async (id: string, branchId?: string): Promise<PromotionDetail> => {
    try {
      return (
        await apiClient.get<ApiSuccess<PromotionDetail>>(
          scopedPath(`/promotions/${encodeURIComponent(id)}`, branchId),
        )
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  usage: async (id: string, page: number, limit: number, branchId?: string) => {
    try {
      return await apiClient.get<ApiPageSuccess<PromotionUsage>>(
        withQuery(`/promotions/${encodeURIComponent(id)}/usage`, { page, limit, branchId }),
      );
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  update: async (id: string, input: PromotionPayload, branchId?: string): Promise<Promotion> => {
    try {
      return (
        await apiClient.patch<ApiSuccess<Promotion>>(
          scopedPath(`/promotions/${encodeURIComponent(id)}`, branchId),
          input,
        )
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  setActive: async (id: string, active: boolean, branchId?: string): Promise<Promotion> => {
    try {
      return (
        await apiClient.post<ApiSuccess<Promotion>>(
          scopedPath(
            `/promotions/${encodeURIComponent(id)}/${active ? 'activate' : 'deactivate'}`,
            branchId,
          ),
          {},
        )
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
};
