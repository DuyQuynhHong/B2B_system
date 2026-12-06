'use client';

import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { listLocations } from '@/features/workspace/components/workspace-location-switcher';
import type { ManagedLocation } from '@/lib/api/types';
import styles from './reports.module.css';

export function ReportLocationFilter({
  location,
  disabled = false,
  onChange,
}: {
  location: ManagedLocation | undefined;
  disabled?: boolean;
  onChange: (location: ManagedLocation | undefined) => void;
}) {
  const user = useAuthStore((state) => state.session?.user);
  const branches = useQuery({
    queryKey: ['workspace-locations', user?.businessId, 'branches'],
    queryFn: () => listLocations('branches'),
    enabled: !disabled && Boolean(user?.permissions.includes('branches.read')),
  });
  const warehouses = useQuery({
    queryKey: ['workspace-locations', user?.businessId, 'warehouses'],
    queryFn: () => listLocations('warehouses'),
    enabled: !disabled && Boolean(user?.permissions.includes('warehouses.read')),
  });
  const locations = [
    { kind: 'branches', group: 'Chi nhánh', records: branches.data },
    { kind: 'warehouses', group: 'Kho', records: warehouses.data },
  ] as const;
  const byValue = new Map<string, ManagedLocation>();
  const options = [
    { value: '', label: 'Toàn cửa hàng' },
    ...locations.flatMap(({ kind, group, records }) =>
      (records ?? []).map((record) => {
        const value = `${kind}:${record.id}`;
        const label = String(record.name ?? record.code ?? '—');

        byValue.set(value, { kind, id: record.id, name: label });

        return { value, label, group };
      }),
    ),
  ];
  const label = location?.name ?? 'Toàn cửa hàng';

  return (
    <SearchFilter
      ariaLabel="Lọc theo địa điểm"
      className={styles.locationFilter}
      disabled={disabled}
      triggerContent={
        <div className="flex min-w-0 items-center gap-2">
          <MapPin aria-hidden="true" className="shrink-0" size={16} />
          <span title={label}>{label}</span>
        </div>
      }
      triggerClassName={`ikiot-filter ${styles.branchFilter}`}
      value={location ? `${location.kind}:${location.id}` : ''}
      onChange={(value) => onChange(byValue.get(value))}
      options={options}
    />
  );
}
