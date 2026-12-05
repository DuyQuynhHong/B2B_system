import type { AuthUser } from '@/lib/api/types';

export function canManageHolidays(user?: AuthUser | null) {
  return (
    user?.role.code === 'MANAGER' &&
    !user.managedLocation &&
    !user.workLocation &&
    user.permissions.includes('holidays.read')
  );
}
