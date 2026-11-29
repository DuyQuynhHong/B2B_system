import { listResource, type RetailRecord } from '@/features/workspace/retail.api';

export const adjustmentResource = 'stock-adjustments';

export const adjustmentStatuses = {
  DRAFT: 'Chờ duyệt',
  CONFIRMED: 'Đã xác nhận',
  POSTED: 'Đã điều chỉnh',
  CANCELLED: 'Đã hủy',
};

export type AdjustmentStatus = keyof typeof adjustmentStatuses;

export type AdjustmentAction = 'approve' | 'post' | 'cancel';

export interface Adjustment extends RetailRecord {
  code: string;
  warehouseId: string;
  locationType: 'warehouse' | 'branch';
  locationName: string | null;
  itemCount: number;
  totalDifference: string;
  status: AdjustmentStatus;
  createdAt: string;
  reason: string;
}

export interface AdjustmentDetail extends RetailRecord {
  version: number;
  confirmedAt: string | null;
  postedAt: string | null;
  creator?: { fullName: string; username: string; phone: string | null } | null;
  approver?: { fullName: string; username: string } | null;
  items: {
    id: string;
    productId: string;
    product?: { name: string; sku: string | null; imageUrl?: string | null } | null;
    systemQuantity: string;
    actualQuantity: string;
    difference: string | null;
    note?: string | null;
  }[];
}

export interface AdjustmentDraft {
  warehouseId: string;
  adjustmentBranchId?: string;
  reason?: string;
  items: { productId: string; actualQuantity: string; note?: string }[];
}

export type AdjustmentUpdate = { version: number; items: AdjustmentDraft['items'] };

export function validQuantity(value: string) {
  return /^\d{1,16}$/.test(value) && /[1-9]/.test(value);
}

export function stockQuery(warehouseId: string | undefined, productId: string | undefined) {
  return {
    queryKey: ['stock-adjustment-inventory', warehouseId, productId],
    queryFn: async () => {
      const stock = await listResource('inventory', { warehouseId, productId, limit: 1 });

      return String(stock.data[0]?.quantity ?? 0);
    },
    enabled: Boolean(warehouseId && productId),
    refetchOnMount: 'always' as const,
  };
}

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
const day = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function quantity(value: number | string) {
  return number.format(Number(value));
}

export function delta(value: number | string) {
  return `${Number(value) > 0 ? '+' : ''}${quantity(value)}`;
}

export function dateLabel(value: string, includeTime = false) {
  const date = new Date(value);

  return Number.isFinite(date.getTime()) ? (includeTime ? dateTime : day).format(date) : '—';
}

export function locationLabel(record: Adjustment) {
  return record.locationName
    ? `${record.locationName} (${locationTypeLabel(record.locationType)})`
    : '—';
}

export function locationTypeLabel(type: Adjustment['locationType']) {
  return type === 'branch' ? 'Chi nhánh' : 'Kho';
}

export function locationOption(
  record: { id: string; name?: unknown },
  type: Adjustment['locationType'],
) {
  const label = locationTypeLabel(type);

  return { value: `${type}:${record.id}`, label: `${String(record.name ?? label)} (${label})` };
}

export async function listLocations(
  resource: 'warehouses' | 'branches',
  status: 'ACTIVE' | 'INACTIVE',
) {
  const first = await listResource(resource, { status, limit: 100 });
  const result = [...first.data];

  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const next = await listResource(resource, { status, limit: 100, page });

    result.push(...next.data);
  }

  return result;
}
