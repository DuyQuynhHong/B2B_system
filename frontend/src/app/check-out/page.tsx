'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';
import { CounterSale } from '@/features/sales/counter-sale';
import { appRoutes } from '@/lib/routes';

export default function CheckoutPage() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const [mounted, setMounted] = useState(false);
  const [branchId, setBranchId] = useState<string>();

  useEffect(() => {
    setBranchId(new URLSearchParams(window.location.search).get('branchId') ?? undefined);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !session) {
      router.replace(appRoutes.login);
    }
  }, [mounted, router, session]);

  if (!mounted || !session) {
    return null;
  }

  if (!session.user.permissions.includes('pos.read')) {
    return (
      <main className="mx-auto max-w-lg p-6">
        <div className="error-block" role="alert">
          Tài khoản chưa được cấp quyền bán tại quầy.
        </div>
        <Link
          className="mt-4 inline-block text-sm font-semibold text-primary"
          href={appRoutes.dashboard}
        >
          Về trang tổng quan
        </Link>
      </main>
    );
  }

  return (
    <CounterSale
      initialBranchId={branchId}
      onClose={() => {
        window.close();

        if (!window.closed) {
          router.replace(appRoutes.dashboard);
        }
      }}
    />
  );
}
