'use client';

import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { listLocations } from '@/features/workspace/components/workspace-location-switcher';
import styles from './reports.module.css';

export function BranchReportFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const user = useAuthStore((state) => state.session?.user);
  const branches = useQuery({
    queryKey: ['workspace-locations', user?.businessId, user?.id, 'branches'],
    queryFn: () => listLocations('branches'),
    enabled: Boolean(user?.permissions.includes('branches.read')),
  });

  return (
    <SearchFilter
      ariaLabel="Lọc theo chi nhánh"
      className={styles.locationFilter}
      triggerContent={<MapPin size={16} />}
      triggerClassName={`ikiot-filter ${styles.branchFilter}`}
      value={value}
      onChange={onChange}
      options={[
        { value: '', label: 'Toàn cửa hàng' },
        ...(branches.data ?? []).map((branch) => ({
          value: branch.id,
          label: String(branch.name ?? branch.code),
        })),
      ]}
    />
  );
}
