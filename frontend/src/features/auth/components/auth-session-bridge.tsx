'use client';

import { useEffect } from 'react';

import { refreshAuthSession, registerAuthSessionManager } from '@/lib/api/client';

import { useAuthStore } from '../auth.store';

export function AuthSessionBridge() {
  const session = useAuthStore((state) => state.session);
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

  useEffect(() => {
    if (!session) {
      return;
    }

    const storedExpiry = session.accessTokenExpiresAt
      ? Date.parse(session.accessTokenExpiresAt)
      : Number.NaN;
    const accessTokenExpiresAt = Number.isFinite(storedExpiry) ? storedExpiry : Date.now();
    const refreshDelay = Math.max(accessTokenExpiresAt - Date.now() - 30_000, 0);
    const timeout = window.setTimeout(() => {
      void refreshAuthSession().catch(() => {
        clearSession();
      });
    }, refreshDelay);

    return () => window.clearTimeout(timeout);
  }, [clearSession, session]);

  return null;
}
