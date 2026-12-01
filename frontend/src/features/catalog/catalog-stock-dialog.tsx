'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Warehouse } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/auth.store';
import { getResource } from '@/features/workspace/retail.api';

type Stock = { name: string; quantity: string; availableQuantity: string };
type StockBreakdown = {
  totalQuantity: string;
  totalAvailable: string;
  locations: (Stock & {
    id: string;
    branchId: string | null;
    warehouses: (Stock & { id: string })[];
  })[];
};

const quantityFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });

export function CatalogStockDialog({
  resource,
  id,
  name,
}: {
  resource: 'products' | 'combos';
  id: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const account = useAuthStore((state) => state.session?.user);
  const query = useQuery({
    queryKey: [resource, 'stock-locations', id, account?.businessId, account?.id],
    queryFn: () =>
      getResource<StockBreakdown>(`/${resource}/${encodeURIComponent(id)}/stock-locations`),
    enabled: open && Boolean(account),
    staleTime: 0,
  });
  const isCombo = resource === 'combos';
  const format = (value: string) => quantityFormat.format(Number(value)) + (isCombo ? ' bộ' : '');

  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} type="button">
        <Warehouse className="size-4" aria-hidden="true" /> Xem tồn kho
      </button>
      <Modal
        className="sm:max-w-md"
        description={name}
        onClose={() => setOpen(false)}
        open={open}
        title="Tồn kho"
      >
        {query.isPending ? (
          <p className="text-sm text-muted" role="status">
            Đang tải tồn kho…
          </p>
        ) : query.isError ? (
          <div className="error-block" role="alert">
            <p>{query.error.message}</p>
            <button className="mt-2 underline" onClick={() => void query.refetch()} type="button">
              Thử lại
            </button>
          </div>
        ) : (
          <section className="overflow-hidden rounded-2xl border border-border-strong">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <span className="text-sm text-muted">
                {isCombo ? 'Tổng số bộ khả dụng' : 'Tổng tồn kho'}
              </span>
              <strong className="tabular-nums text-success">
                {format(query.data.totalQuantity)}
              </strong>
            </div>
            <div className="space-y-2 p-4">
              <h3 className="text-sm font-medium text-muted">Chi tiết theo vị trí</h3>
              {!isCombo ? (
                <p className="text-xs text-muted">
                  Khả dụng để bán {format(query.data.totalAvailable)}
                </p>
              ) : null}
              {query.data.locations.length ? (
                <ul className="grid gap-2">
                  {query.data.locations.map((location) => (
                    <li key={location.id}>
                      <details className="group rounded-xl bg-surface-hover">
                        <summary
                          className="flex min-h-10 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
                          tabIndex={0}
                        >
                          <span className="min-w-0 flex-1 break-words">
                            {location.name}
                            <small className="block text-muted">
                              {location.branchId ? 'Chi nhánh' : 'Kho'}
                            </small>
                          </span>
                          <strong className="shrink-0 tabular-nums">
                            {format(location.quantity)}
                          </strong>
                          <ChevronDown
                            className="size-4 shrink-0 text-muted group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <ul className="divide-y divide-border border-t border-border px-3 text-sm">
                          {location.warehouses.map((warehouse) => (
                            <li
                              className="flex items-start justify-between gap-3 py-2"
                              key={warehouse.id}
                            >
                              <span className="min-w-0 break-words">{warehouse.name}</span>
                              <span className="shrink-0 text-right tabular-nums">
                                {format(warehouse.quantity)}
                                {!isCombo && warehouse.availableQuantity !== warehouse.quantity ? (
                                  <small className="block text-muted">
                                    Khả dụng {format(warehouse.availableQuantity)}
                                  </small>
                                ) : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Chưa có kho trong phạm vi tài khoản.</p>
              )}
            </div>
          </section>
        )}
      </Modal>
    </>
  );
}
