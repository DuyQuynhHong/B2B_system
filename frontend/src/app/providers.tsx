'use client';

import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ManagedWorkspaceGuard } from '@/features/workspace/components/managed-workspace-guard';
import { useEffect, useState, type ReactNode } from 'react';

import { AuthSessionBridge } from '@/features/auth/components/auth-session-bridge';
import { ActionFeedbackProvider, notify } from '@/components/ui/action-feedback';
import { themeStorageKey } from '@/features/workspace/theme-storage';
import { useThemeStore } from '@/features/workspace/theme.store';

type AppProvidersProps = Readonly<{ children: ReactNode }>;

export function AppProviders({ children }: AppProvidersProps) {
  const theme = useThemeStore((state) => state.theme);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        mutationCache: new MutationCache({
          onSuccess: (_result, _input, _context, mutation) => {
            const message = mutation.meta?.successMessage;

            if (typeof message === 'string') {
              notify(message);
            }
          },
        }),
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
      <ActionFeedbackProvider>
        <AuthSessionBridge />
        <ManagedWorkspaceGuard>{children}</ManagedWorkspaceGuard>
      </ActionFeedbackProvider>
    </QueryClientProvider>
  );
}
