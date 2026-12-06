'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuthStore } from '@/features/auth/auth.store';

export interface WorkspaceLocation {
  businessId: string;
  userId: string;
  id: string;
  kind: 'branches' | 'warehouses';
  name: string;
}

interface WorkspaceLocationState {
  location: WorkspaceLocation | null;
  setLocation: (location: WorkspaceLocation | null) => void;
}

export const useWorkspaceLocationStore = create<WorkspaceLocationState>()(
  persist(
    (set) => ({
      location: null,
      setLocation: (location) => set({ location }),
    }),
    {
      name: 'ikiot-workspace-location',
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ location }) => ({ location }),
    },
  ),
);

export function useWorkspaceLocation() {
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocationStore((state) => state.location);

  const assigned = user?.managedLocation ?? user?.workLocation;

  if (user && assigned) {
    return { ...assigned, businessId: user.businessId, userId: user.id };
  }

  return location?.businessId === user?.businessId && location?.userId === user?.id
    ? location
    : null;
}

export function useWorkspaceLocationFilters() {
  const location = useWorkspaceLocation();

  return {
    branchId: location?.kind === 'branches' ? location.id : undefined,
    warehouseId: location?.kind === 'warehouses' ? location.id : undefined,
  };
}
