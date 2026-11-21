'use client';

import { useEffect, useRef } from 'react';

import { registerAuthSessionManager } from '@/lib/api/client';
import type { AuthSession } from '@/lib/api/types';

import { useAuthStore } from '../auth.store';

export function AuthSessionBridge() {
  const session = useAuthStore((state) => state.session);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const sessionRef = useRef<AuthSession | null>(session);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(
    () =>
      registerAuthSessionManager({
        getSession: () => sessionRef.current,
        setSession,
        clearSession,
      }),
    [clearSession, setSession],
  );

  return null;
}
