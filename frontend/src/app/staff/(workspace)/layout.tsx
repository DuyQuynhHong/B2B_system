'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { WorkspaceShell } from '@/features/workspace/components/workspace-shell';
import { staffRoutes } from '@/lib/routes';

const pages: Record<string, { title: string; description: string }> = {
  [staffRoutes.checkIn]: {
    title: 'Chấm công',
    description: 'Xem ca làm hôm nay và ghi lại giờ vào, giờ ra.',
  },
  [staffRoutes.profile]: {
    title: 'Hồ sơ cá nhân',
    description: 'Xem và cập nhật thông tin liên hệ của bạn.',
  },
  [staffRoutes.registerSchedule]: {
    title: 'Đăng ký ca',
    description: 'Soạn và lưu bản nháp cho ca bạn muốn đăng ký.',
  },
  [staffRoutes.mySchedule]: {
    title: 'Lịch của tôi',
    description: 'Xem các ca làm đã được phân công theo tuần.',
  },
};

export default function StaffWorkspaceLayout({ children }: { children: ReactNode }) {
  const page = pages[usePathname()] ?? pages[staffRoutes.checkIn];

  return (
    <WorkspaceShell {...page} staff>
      {children}
    </WorkspaceShell>
  );
}
