import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AuthSession, AuthUser } from '@/lib/api/types';

interface AuthState {
  session: AuthSession | null;
  setSession: (session: AuthSession) => void;
  syncUser: (user: AuthUser) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      setSession: (session) =>
        set({
          session: {
            ...session,
            accessTokenExpiresAt: new Date(Date.now() + session.expiresIn * 1000).toISOString(),
          },
        }),
      syncUser: (user) =>
        set(({ session }) =>
          session &&
          session.user.id === user.id &&
          session.user.businessId === user.businessId &&
          session.user !== user
            ? { session: { ...session, user } }
            : {},
        ),
      clearSession: () => set({ session: null }),
    }),
    {
      name: 'ikiot-auth-session',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ session: state.session }),
    },
  ),
);
