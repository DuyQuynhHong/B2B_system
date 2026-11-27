'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';

import { AuthSessionBridge } from '@/features/auth/components/auth-session-bridge';
import { themeStorageKey } from '@/features/workspace/theme-storage';
import { useThemeStore } from '@/features/workspace/theme.store';

type AppProvidersProps = Readonly<{ children: ReactNode }>;

export function AppProviders({ children }: AppProvidersProps) {
  const theme = useThemeStore((state) => state.theme);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
            staleTime: 30_000,
          },
          mutations: {
            retry: 0,
          },
        },
      }),
  );

  useEffect(() => {
    const root = document.documentElement;

    root.setAttribute('theme', theme);
    root.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    function syncTheme(event: StorageEvent) {
      if (event.key === themeStorageKey) {
        void useThemeStore.persist.rehydrate();
      }
    }

    window.addEventListener('storage', syncTheme);

    return () => window.removeEventListener('storage', syncTheme);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionBridge />
      {children}
    </QueryClientProvider>
  );
}
