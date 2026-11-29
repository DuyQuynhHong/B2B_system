'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';
import { CounterSale } from '@/features/sales/counter-sale';
import { staffRoutes } from '@/lib/routes';

export default function StaffCheckoutPage() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !session) {
      router.replace(staffRoutes.login);
    }
  }, [mounted, router, session]);

  if (!mounted || !session) {
    return (
      <p className="p-6 text-sm text-muted" role="status">
        Đang kiểm tra phiên đăng nhập…
      </p>
    );
  }

  if (!session.user.permissions.includes('pos.read')) {
    return (
      <main className="mx-auto max-w-lg p-6">
        <div className="error-block" role="alert">
          Tài khoản chưa được cấp quyền bán tại quầy.
        </div>
        <Link
          className="mt-4 inline-block text-sm font-semibold text-primary"
          href={staffRoutes.checkIn}
        >
          Về trang chấm công
        </Link>
      </main>
    );
  }

  return (
    <CounterSale
      initialBranchId={session.user.branchId ?? undefined}
      onClose={() => router.replace(staffRoutes.checkIn)}
    />
  );
}
