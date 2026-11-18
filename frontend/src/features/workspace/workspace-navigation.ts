import {
  ContactRound,
  LayoutDashboard,
  ShieldCheck,
  Tags,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

import { appRoutes } from '@/lib/routes';
import type { UserRole } from '@/lib/api/types';

export interface WorkspaceNavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles?: readonly UserRole[];
}

export interface WorkspaceNavigationGroup {
  label: string;
  items: readonly WorkspaceNavigationItem[];
}

export const workspaceNavigation: readonly WorkspaceNavigationGroup[] = [
  {
    label: 'Tổng quan',
    items: [
      {
        label: 'Không gian làm việc',
        href: appRoutes.dashboard,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: 'Quản lý khách hàng',
    items: [
      {
        label: 'Khách hàng',
        href: appRoutes.crmCustomers,
        icon: UsersRound,
        roles: ['ADMIN', 'MANAGER', 'SALES', 'ACCOUNTANT'],
      },
      {
        label: 'Nhóm khách hàng',
        href: appRoutes.crmCustomerGroups,
        icon: Tags,
        roles: ['ADMIN', 'MANAGER', 'SALES'],
      },
      {
        label: 'Chức vụ liên hệ',
        href: appRoutes.crmPositions,
        icon: ContactRound,
      },
    ],
  },
  {
    label: 'Cài đặt',
    items: [
      {
        label: 'Bảo mật tài khoản',
        href: appRoutes.accountSecurity,
        icon: ShieldCheck,
      },
    ],
  },
] as const;
