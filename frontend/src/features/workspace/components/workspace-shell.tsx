'use client';

import { Bell, Menu, Moon, PanelLeft, Search, ShoppingCart, Sun } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { useCurrentUserQuery } from '@/features/auth/auth.queries';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes, staffRoutes } from '@/lib/routes';
import { useWorkspaceLocation } from '../workspace-location.store';

import { WorkspaceSidebar } from './workspace-sidebar';
import { useThemeStore } from '../theme.store';

interface WorkspaceShellProps {
  title: string;
  description: string;
  children: ReactNode;
  hidePageHeading?: boolean;
  staff?: boolean;
}

export function WorkspaceShell({
  title,
  description,
  children,
  hidePageHeading = false,
  staff = false,
}: WorkspaceShellProps) {
  const router = useRouter();
  const location = useWorkspaceLocation();
  const [isMounted, setIsMounted] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const session = useAuthStore((state) => state.session);
  const theme = useThemeStore((state) => state.theme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const currentUserQuery = useCurrentUserQuery();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted && !session) {
      router.replace(staff ? staffRoutes.login : appRoutes.login);
    }
  }, [isMounted, router, session, staff]);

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

  if (!isMounted || !session) {
    return (
      <main className="grid min-h-screen place-items-center bg-surface-hover px-5">
        <p className="text-sm text-muted" role="status">
          Đang kiểm tra phiên đăng nhập...
        </p>
      </main>
    );
  }

  const user = currentUserQuery.data ?? session.user;

  return (
    <div className="ikiot-app-shell">
      <WorkspaceSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        staff={staff}
      />

      <div className="ikiot-main">
        <header className="ikiot-topbar">
          <div className="ikiot-topbar-left">
            <button
              aria-label="Mở thanh điều hướng"
              className="ikiot-icon-button mobile-only"
              onClick={() => setIsSidebarOpen(true)}
              type="button"
            >
              <Menu aria-hidden="true" />
            </button>
            {!staff ? (
              <>
                <button
                  aria-label="Thu gọn thanh điều hướng"
                  className="ikiot-icon-button desktop-only"
                  type="button"
                >
                  <PanelLeft aria-hidden="true" />
                </button>
                <label className="ikiot-search">
                  <Search aria-hidden="true" />
                  <input aria-label="Tìm kiếm" placeholder="Search..." type="search" />
                </label>
              </>
            ) : null}
          </div>

          <div className="ikiot-topbar-actions">
            {staff ? (
              user.permissions.includes('pos.read') ? (
                <Link className="ikiot-primary-action" href={staffRoutes.checkout}>
                  <ShoppingCart aria-hidden="true" />
                  <span>Bán tại quầy</span>
                </Link>
              ) : null
            ) : (
              <>
                <a
                  className="ikiot-primary-action"
                  href={
                    location?.kind === 'branches'
                      ? `${appRoutes.checkout}?branchId=${encodeURIComponent(location.id)}`
                      : appRoutes.checkout
                  }
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ShoppingCart aria-hidden="true" />
                  <span>Bán tại quầy</span>
                </a>
                <button aria-label="Thông báo" className="ikiot-icon-button" type="button">
                  <Bell aria-hidden="true" />
                </button>
              </>
            )}
            <button
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              className="ikiot-icon-button"
              onClick={toggleTheme}
              type="button"
            >
              {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main className="ikiot-content">
          <div className="ikiot-content-inner">
            {!hidePageHeading ? (
              <div className="mb-7 min-w-0">
                <h1>{title}</h1>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">{description}</p>
              </div>
            ) : null}

            {currentUserQuery.isError ? (
              <div className="error-block mb-6" role="alert">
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
