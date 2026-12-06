'use client';

import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/components/ui/modal';
import { getResource, resourcePath, type RetailRecord } from '@/features/workspace/retail.api';

function money(value: unknown) {
  return value == null ? '—' : `${Number(value).toLocaleString('vi-VN')} ₫`;
}

export function CashSettlementDetail({
  settlement,
  locationName,
  onClose,
}: {
  settlement: RetailRecord;
  locationName?: string;
  onClose: () => void;
}) {
  const detail = useQuery({
    queryKey: ['cash-settlements', 'detail', settlement.id],
    queryFn: () => getResource<RetailRecord>(resourcePath('cash-settlements', settlement.id)),
  });
  const row = detail.data ?? settlement;
  const fields = [
    ['Chi nhánh', locationName || '—'],
    ['Ngày kiểm đếm', String(row.settlementDate ?? '—').slice(0, 10)],
    ['Trạng thái', row.status === 'OPEN' ? 'Đang mở' : 'Đã chốt'],
    ['Tiền đầu ca', money(row.openingCash)],
    ['Tiền theo hệ thống', money(row.systemCash)],
    ['Tiền thực tế', money(row.actualCash)],
    ['Chênh lệch', money(row.difference)],
    ['Ghi chú', String(row.note || '—')],
  ];

  return (
    <Modal open onClose={onClose} title={`Két tiền ${String(row.code ?? '')}`}>
      {detail.isError ? <p role="alert">{detail.error.message}</p> : null}
      <dl className="grid gap-4 sm:grid-cols-2" aria-busy={detail.isFetching}>
        {fields.map(([label, value]) => (
          <div className="min-w-0" key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="wrap-anywhere font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
