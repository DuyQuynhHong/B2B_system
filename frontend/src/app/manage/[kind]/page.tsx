'use client';

import { useQueries } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource } from '@/features/workspace/retail.api';
import { canAccessWorkspacePage } from '@/features/workspace/workspace-access';
import { appRoutes } from '@/lib/routes';

const summaries = [
  { label: 'Mặt hàng trong kho', resource: 'inventory', href: appRoutes.inventory },
  { label: 'Đơn nhập', resource: 'purchases', href: appRoutes.importOrders },
  { label: 'Phiếu chuyển kho', resource: 'stock-transfers', href: appRoutes.stockTransfers },
  { label: 'Đơn hàng', resource: 'orders', href: appRoutes.orders },
];

export default function ManagedLocationPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.session?.user);
  const location = user?.managedLocation;
  const scopedCards = location?.kind === 'branches' ? summaries : summaries.slice(0, 3);
  const cards =
    user && location ? scopedCards.filter(({ href }) => canAccessWorkspacePage(user, href)) : [];
  const queries = useQueries({
    queries: cards.map(({ resource }) => ({
      queryKey: ['managed-location', user?.id, location?.id, resource],
      queryFn: () => listResource(resource, { limit: 1 }),
      enabled: Boolean(location),
    })),
  });

  useEffect(() => {
    if (user && !location) {
      router.replace(appRoutes.dashboard);
    }
  }, [location, router, user]);

  return (
    <ProtectedAuthShell
      title={location?.name ?? 'Quản lý địa điểm'}
      description={location?.kind === 'branches' ? 'Quản lý chi nhánh' : 'Quản lý kho'}
    >
      {location ? (
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
          {cards.map(({ label, href, resource }, index) => (
            <Link
              className="card grid min-w-0 gap-2 p-4 hover:border-primary"
              href={href}
              key={resource}
            >
              <span className="text-sm text-muted">{label}</span>
              <strong className="text-2xl tabular-nums">
                {queries[index]?.data?.meta.total.toLocaleString('vi-VN') ?? '—'}
              </strong>
            </Link>
          ))}
        </div>
      ) : null}
    </ProtectedAuthShell>
  );
}
