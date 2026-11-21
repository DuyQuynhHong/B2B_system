'use client';

import { useEffect } from 'react';

import { registerAuthSessionManager } from '@/lib/api/client';

import { useAuthStore } from '../auth.store';

export function AuthSessionBridge() {
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);

  useEffect(
    () =>
      registerAuthSessionManager({
        getSession: () => useAuthStore.getState().session,
        setSession,
        clearSession,
      }),
    [clearSession, setSession],
  );

  return null;
}
