'use client';

import { LoaderCircle, LogOut, Menu } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { useCurrentUserQuery, useLogoutMutation } from '@/features/auth/auth.queries';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes } from '@/lib/routes';

import { WorkspaceSidebar } from './workspace-sidebar';

interface WorkspaceShellProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function WorkspaceShell({ title, description, children }: WorkspaceShellProps) {
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const session = useAuthStore((state) => state.session);
  const currentUserQuery = useCurrentUserQuery();
  const logoutMutation = useLogoutMutation();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted && !session) {
      router.replace(appRoutes.login);
    }
  }, [isMounted, router, session]);

  useEffect(() => {
    if (!isSidebarOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSidebarOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSettled: () => router.replace(appRoutes.login),
    });
  };

  if (!isMounted || !session) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-5">
        <p className="text-sm text-slate-500" role="status">
          Đang kiểm tra phiên đăng nhập...
        </p>
      </main>
    );
  }

  const user = currentUserQuery.data ?? session.user;

  return (
    <div className="flex min-h-screen bg-slate-50">
      <WorkspaceSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-label="Mở thanh điều hướng"
                className="grid size-10 shrink-0 place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 lg:hidden"
                onClick={() => setIsSidebarOpen(true)}
                type="button"
              >
                <Menu aria-hidden="true" className="size-5" />
              </button>
              <p className="truncate text-sm font-medium text-slate-700">{title}</p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium text-slate-900">{user.fullName}</p>
                <p className="text-xs text-slate-500">{user.role}</p>
              </div>
              <span
                aria-hidden="true"
                className="grid size-9 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
              >
                {user.fullName.trim().charAt(0).toUpperCase()}
              </span>
              <button
                aria-label="Đăng xuất"
                className="grid size-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                disabled={logoutMutation.isPending}
                onClick={handleLogout}
                type="button"
              >
                {logoutMutation.isPending ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <LogOut aria-hidden="true" className="size-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
          <div className="mx-auto max-w-7xl">
            <div className="mb-7 min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-slate-950">{title}</h1>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
            </div>

            {currentUserQuery.isError ? (
              <div
                className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                role="alert"
              >
                Không thể tải thông tin tài khoản mới nhất. Dữ liệu phiên hiện tại đang được hiển
                thị.
              </div>
            ) : null}

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
