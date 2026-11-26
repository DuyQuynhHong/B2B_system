'use client';

import {
  ChevronRight,
  CreditCard,
  EllipsisVertical,
  LogOut,
  Settings,
  UserCircle,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';
import { useCurrentUserQuery } from '@/features/auth/auth.queries';
import { useLogoutMutation } from '@/features/auth/auth.queries';
import { appRoutes } from '@/lib/routes';

import { workspaceNavigation } from '../workspace-navigation';
import { WorkspaceLocationSwitcher } from './workspace-location-switcher';

interface WorkspaceSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function WorkspaceSidebar({ isOpen, onClose }: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const sessionUser = useAuthStore((state) => state.session?.user);
  const currentUser = useCurrentUserQuery();
  const user = currentUser.data ?? sessionUser;
  const logoutMutation = useLogoutMutation();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [accountOpen, setAccountOpen] = useState(false);
  const activeHref = workspaceNavigation
    .flatMap((group) => group.items)
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((left, right) => right.href.length - left.href.length)[0]?.href;

  useEffect(() => {
    const activeGroup = workspaceNavigation.find(
      (group) =>
        group.collapsible !== false && group.items.some((item) => item.href === activeHref),
    );

    if (!activeGroup) {
      return;
    }

    setOpenGroups((current) => {
      if (current[activeGroup.label] === true) {
        return current;
      }

      return { ...current, [activeGroup.label]: true };
    });
  }, [activeHref]);

  const toggleGroup = (label: string) => {
    setOpenGroups((current) => ({ ...current, [label]: !current[label] }));
  };

  return (
    <>
      <button
        aria-label="Đóng thanh điều hướng"
        className={`fixed inset-0 z-40 bg-black/15 transition-opacity lg:hidden ${isOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onClose}
        type="button"
      />
      <aside
        aria-label="Điều hướng chính"
        className={`workspace-sidebar fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col p-3 shadow-xl transition-transform lg:static lg:z-auto lg:translate-x-0 lg:shadow-none ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <WorkspaceLocationSwitcher />
        <nav className="sidebar-navigation">
          {workspaceNavigation.map((group) => {
            const hasActiveItem = group.items.some((item) => activeHref === item.href);
            const isGroupOpen =
              group.collapsible === false || (openGroups[group.label] ?? hasActiveItem);
            const links = group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeHref === item.href;

              return (
                <Link
                  aria-current={isActive ? 'page' : undefined}
                  className={isActive ? 'sidebar-link is-active' : 'sidebar-link'}
                  href={item.href}
                  key={`${item.href}:${item.label}`}
                  onClick={onClose}
                >
                  {Icon ? <Icon aria-hidden="true" /> : null}
                  <span>{item.label}</span>
                </Link>
              );
            });

            if (group.collapsible === false) {
              return (
                <section className="sidebar-group" key={group.label}>
                  {group.label ? <p className="sidebar-group-label">{group.label}</p> : null}
                  <div className="sidebar-links">{links}</div>
                </section>
              );
            }

            return (
              <section className="sidebar-group" key={group.label}>
                {group.sectionLabel ? (
                  <p className="sidebar-group-label">{group.sectionLabel}</p>
                ) : null}
                <button
                  aria-expanded={isGroupOpen}
                  className="sidebar-group-trigger"
                  onClick={() => toggleGroup(group.label)}
                  type="button"
                >
                  {group.icon ? <group.icon aria-hidden="true" /> : null}
                  <span>{group.label}</span>
                  {group.badge ? <small className="sidebar-badge">{group.badge}</small> : null}
                  <ChevronRight aria-hidden="true" className={isGroupOpen ? 'rotate-90' : ''} />
                </button>
                {isGroupOpen ? <div className="sidebar-submenu">{links}</div> : null}
              </section>
            );
          })}
        </nav>
        {accountOpen ? (
          <div className="sidebar-account-menu" id="sidebar-account-menu">
            <div className="sidebar-account-menu-heading">
              <strong>{user?.fullName}</strong>
              <small>{user?.phone ?? user?.username}</small>
            </div>
            <Link
              className="sidebar-link"
              href="/account"
              onClick={() => {
                setAccountOpen(false);
                onClose();
              }}
            >
              <UserCircle aria-hidden="true" />
              <span>Tài khoản</span>
            </Link>
            <Link
              className="sidebar-link"
              href="/account/billing"
              onClick={() => {
                setAccountOpen(false);
                onClose();
              }}
            >
              <CreditCard aria-hidden="true" />
              <span>Thanh toán</span>
            </Link>
            <Link
              className="sidebar-link"
              href="/account/configuration"
              onClick={() => {
                setAccountOpen(false);
                onClose();
              }}
            >
              <Settings aria-hidden="true" />
              <span>Cấu hình</span>
            </Link>
            <button
              className="sidebar-link w-full"
              disabled={logoutMutation.isPending}
              onClick={() => logoutMutation.mutate()}
              type="button"
            >
              <LogOut aria-hidden="true" />
              <span>{logoutMutation.isPending ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
            </button>
          </div>
        ) : null}
        <button
          aria-controls="sidebar-account-menu"
          aria-expanded={accountOpen}
          className="sidebar-account-button"
          onClick={() => setAccountOpen((current) => !current)}
          type="button"
        >
          <span className="sidebar-avatar">
            {user?.fullName?.slice(0, 2).toUpperCase() ?? 'TH'}
          </span>
          <span className="sidebar-account-copy">
            <strong>{user?.fullName ?? 'Tài khoản'}</strong>
            <small>{user?.role.name ?? user?.username ?? ''}</small>
          </span>
          <EllipsisVertical aria-hidden="true" />
        </button>
      </aside>
    </>
  );
}
