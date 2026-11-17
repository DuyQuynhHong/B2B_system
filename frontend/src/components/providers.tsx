'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { ApiError } from '@/lib/api/errors';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30000,
            refetchOnWindowFocus: true,
            retry: (count, error) =>
              !(
                error instanceof ApiError && [400, 401, 403, 404, 409, 500].includes(error.status)
              ) && count < 1,
          },
          mutations: { retry: false },
        },
      }),
  );

  useEffect(() => {
    void useWorkspaceStore.persist.rehydrate();
  }, []);

  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster richColors closeButton position="bottom-right" />
    </QueryClientProvider>
  );
}
