export type PromotionStatus = 'ACTIVE' | 'INACTIVE';

export type PromotionRuntimeStatus = 'RUNNING' | 'UPCOMING' | 'EXPIRED' | 'INACTIVE';

export interface Promotion {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: string;
  maxDiscountAmount: string | null;
  minOrderAmount: string;
  scope: 'ALL' | 'CATEGORY' | 'PRODUCT';
  branchId: string | null;
  branchIds: string[];
  categoryId: string | null;
  categoryIds: string[];
  productIds: string[];
  allowStacking: boolean;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usageCount: number;
  startAt: string;
  endAt: string;
  status: PromotionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionListQuery {
  page: number;
  limit: number;
  keyword?: string;
  branchId?: string;
  state?: PromotionRuntimeStatus;
  sort?: 'name' | 'createdAt';
  direction?: 'asc' | 'desc';
}

export interface PromotionPage {
  data: Promotion[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PromotionOption {
  id: string;
  name: string;
}

export interface PromotionDetail extends Promotion {
  branchNames: string[];
  targetNames: string[];
}

export interface PromotionUsage {
  orderId: string;
  orderCode: string;
  usedAt: string;
  customerName: string | null;
  branchName: string;
  totalAmount: string;
  currency: string;
}
