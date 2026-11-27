import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { themeStorageKey } from './theme-storage';

type Theme = 'dark' | 'light';

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'light',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' })),
    }),
    {
      name: themeStorageKey,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
