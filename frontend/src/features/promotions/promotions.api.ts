import { normalizeApiError } from '@/lib/api/api-error';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';

import type { PromotionPayload } from './promotions.schema';
import type { Promotion, PromotionListQuery, PromotionPage } from './promotions.types';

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
};
