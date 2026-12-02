'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { CatalogListHeading } from '@/components/ui/catalog-list-heading';

import { WorkspaceShell } from '@/features/workspace/components/workspace-shell';
import { staffRoutes } from '@/lib/routes';

const pages: Record<string, { title: string; description: string }> = {
  [staffRoutes.warehouse]: {
    title: 'Kho vận',
    description: 'Theo dõi tồn kho và xử lý giao dịch tại địa điểm được giao.',
  },
  [staffRoutes.checkIn]: {
    title: 'Chấm công',
    description: 'Ghi giờ vào, giờ ra và xem lịch sử chấm công theo tháng.',
  },
  [staffRoutes.profile]: {
    title: 'Hồ sơ cá nhân',
    description: 'Xem và cập nhật thông tin liên hệ của bạn.',
  },
  [staffRoutes.registerSchedule]: {
    title: 'Đăng ký ca',
    description: 'Gửi yêu cầu đăng ký ca và theo dõi kết quả duyệt.',
  },
  [staffRoutes.mySchedule]: {
    title: 'Lịch của tôi',
    description: 'Xem các ca làm đã được phân công theo tuần.',
  },
};

export default function StaffWorkspaceLayout({ children }: { children: ReactNode }) {
  const page = pages[usePathname()] ?? pages[staffRoutes.checkIn];

  return (
    <WorkspaceShell {...page} hidePageHeading staff>
      <div className="ikiot-inner-page gap-6">
        <CatalogListHeading {...page} homeHref={staffRoutes.checkIn} section="Nhân viên" />
        {children}
      </div>
    </WorkspaceShell>
  );
}
