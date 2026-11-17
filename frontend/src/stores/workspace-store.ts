import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface WorkspaceState {
  sidebarCollapsed: boolean;
  pageSize: number;
  mobileMenuOpen: boolean;
  setSidebarCollapsed: (value: boolean) => void;
  setPageSize: (value: number) => void;
  setMobileMenuOpen: (value: boolean) => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      pageSize: 20,
      mobileMenuOpen: false,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setPageSize: (pageSize) => set({ pageSize }),
      setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
    }),
    {
      name: 'b2b-workspace-preferences',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        pageSize: state.pageSize,
      }),
    },
  ),
);
