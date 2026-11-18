'use client';

import { Building2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { appRoutes } from '@/lib/routes';
import { useAuthStore } from '@/features/auth/auth.store';

import { workspaceNavigation } from '../workspace-navigation';

interface WorkspaceSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function WorkspaceSidebar({ isOpen, onClose }: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const role = useAuthStore((state) => state.session?.user.role);

  return (
    <>
      <button
        aria-label="Đóng thanh điều hướng"
        className={`fixed inset-0 z-40 bg-black/15 transition-opacity motion-reduce:transition-none lg:hidden ${
          isOpen
            ? 'pointer-events-auto opacity-100 duration-500'
            : 'pointer-events-none opacity-0 duration-350'
        }`}
        onClick={onClose}
        type="button"
      />

      <aside
        aria-label="Điều hướng chính"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-white shadow-xl transition-transform [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none lg:static lg:z-auto lg:translate-x-0 lg:shadow-none ${
          isOpen ? 'translate-x-0 duration-500' : '-translate-x-full duration-350'
        }`}
      >
        <button className="sr-only" onClick={onClose} type="button">
          Đóng thanh điều hướng
        </button>

        <div className="flex h-16 shrink-0 items-center border-b border-slate-200 px-5">
          <Link
            className="flex min-w-0 items-center gap-3"
            href={appRoutes.dashboard}
            onClick={onClose}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-700 text-white">
              <Building2 aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-950">
                B2B System
              </span>
              <span className="block truncate text-xs text-slate-500">Quản trị doanh nghiệp</span>
            </span>
          </Link>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          {workspaceNavigation.map((group, groupIndex) => (
            <div className={groupIndex === 0 ? '' : 'mt-5'} key={group.label}>
              <p className="h-8 px-3 text-xs font-medium uppercase tracking-wide text-slate-500">
                {group.label}
              </p>
              <div className="flex flex-col gap-1">
                {group.items
                  .filter((item) => !item.roles || (role && item.roles.includes(role)))
                  .map((item) => {
                    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;

                    return (
                      <Link
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm transition-colors ${
                          isActive
                            ? 'bg-blue-50 font-medium text-blue-700'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                        }`}
                        href={item.href}
                        key={item.href}
                        onClick={onClose}
                      >
                        <Icon aria-hidden="true" className="size-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-5 py-4 text-xs leading-5 text-slate-500">Không gian quản lý nội bộ</div>
      </aside>
    </>
  );
}
