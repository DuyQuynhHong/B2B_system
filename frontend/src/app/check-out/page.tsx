'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';
import { CounterSale } from '@/features/sales/counter-sale';
import { useThemeStore } from '@/features/workspace/theme.store';
import { appRoutes } from '@/lib/routes';

export default function CheckoutPage() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const theme = useThemeStore((state) => state.theme);
  const [mounted, setMounted] = useState(false);
  const [branchId, setBranchId] = useState<string>();

  useEffect(() => {
    setBranchId(new URLSearchParams(window.location.search).get('branchId') ?? undefined);
    setMounted(true);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    function syncTheme(event: StorageEvent) {
      if (event.key === useThemeStore.persist.getOptions().name) {
        void useThemeStore.persist.rehydrate();
      }
    }

    window.addEventListener('storage', syncTheme);

    return () => window.removeEventListener('storage', syncTheme);
  }, []);

  useEffect(() => {
    if (mounted && !session) {
      router.replace(appRoutes.login);
    }
  }, [mounted, router, session]);

  if (!mounted || !session) {
    return null;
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
