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

  return `${path}?${parameters.toString()}`;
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
  create: async (input: PromotionPayload): Promise<Promotion> => {
    try {
      return (await apiClient.post<ApiSuccess<Promotion>>('/promotions', input)).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  detail: async (id: string): Promise<PromotionDetail> => {
    try {
      return (
        await apiClient.get<ApiSuccess<PromotionDetail>>(`/promotions/${encodeURIComponent(id)}`)
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  usage: async (id: string, page: number, limit: number) => {
    try {
      return await apiClient.get<ApiPageSuccess<PromotionUsage>>(
        withQuery(`/promotions/${encodeURIComponent(id)}/usage`, { page, limit }),
      );
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  update: async (id: string, input: PromotionPayload): Promise<Promotion> => {
    try {
      return (
        await apiClient.patch<ApiSuccess<Promotion>>(`/promotions/${encodeURIComponent(id)}`, input)
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
  setActive: async (id: string, active: boolean): Promise<Promotion> => {
    try {
      return (
        await apiClient.post<ApiSuccess<Promotion>>(
          `/promotions/${encodeURIComponent(id)}/${active ? 'activate' : 'deactivate'}`,
          {},
        )
      ).data;
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  },
};
