'use client';

import {
  CalendarDays,
  ChevronRight,
  Clock3,
  CreditCard,
  Store,
  EllipsisVertical,
  LogOut,
  Settings,
  Truck,
  UserCircle,
  Warehouse,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';
import { useCurrentUserQuery } from '@/features/auth/auth.queries';
import { useLogoutMutation } from '@/features/auth/auth.queries';
import { appRoutes, staffRoutes } from '@/lib/routes';

import { managedWorkspaceHome, managementNavigation } from '../managed-workspace';
import { isWarehouseStaff, warehouseStaffTasks } from '../staff-navigation';
import { workspaceNavigation } from '../workspace-navigation';
import { canAccessWorkspacePage } from '../workspace-access';
import { useWorkspaceLocation } from '../workspace-location.store';
import { WorkspaceLocationSwitcher } from './workspace-location-switcher';

interface WorkspaceSidebarProps {
  staff?: boolean;
  isOpen: boolean;
  onClose: () => void;
}

const staffNavigation: typeof workspaceNavigation = [
  {
    label: 'Công việc',
    collapsible: false,
    items: [
      { href: staffRoutes.checkIn, label: 'Chấm công', icon: Clock3 },
      { href: staffRoutes.mySchedule, label: 'Lịch của tôi', icon: CalendarDays },
      { href: appRoutes.shipper, label: 'Đơn giao của tôi', icon: Truck },
      { href: staffRoutes.profile, label: 'Hồ sơ cá nhân', icon: UserCircle },
    ],
  },
];

const sidebarState = new Map<string, { scrollTop: number; groups: Record<string, boolean> }>();

export function WorkspaceSidebar({ isOpen, onClose, staff = false }: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const sessionUser = useAuthStore((state) => state.session?.user);
  const currentUser = useCurrentUserQuery();
  const user = currentUser.data ?? sessionUser;
  const location = useWorkspaceLocation();
  const logoutMutation = useLogoutMutation();
  const navigationRef = useRef<HTMLElement>(null);
  const sidebarKey = user ? `${user.businessId}:${user.id}:${staff}` : '';
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(
    () => sidebarState.get(sidebarKey)?.groups ?? {},
  );
  const [accountOpen, setAccountOpen] = useState(false);
  const managed = user?.managedLocation;
  const managedKind = managed?.kind;
  const warehouseStaff = isWarehouseStaff(user);
  const workLocation = user?.workLocation;
  const configuration = [
    appRoutes.storeConfiguration,
    '/account/configuration/branches',
    '/account/configuration/warehouses',
  ].find((path) => user && canAccessWorkspacePage(user, path));
  const navigation = useMemo(() => {
    if (!user) {
      return [];
    }

    const allowed = (groups: typeof workspaceNavigation) =>
      groups
        .map((group) => ({
          ...group,
          items: group.items.filter(({ href }) =>
            canAccessWorkspacePage(user, href, location?.kind),
          ),
        }))
        .filter((group) => group.items.length > 0);

    if (managedKind) {
      return allowed(managementNavigation(managedKind));
    }

    if (!staff) {
      return allowed(workspaceNavigation);
    }

    const personal = allowed(staffNavigation);

    if (!warehouseStaff) {
      return personal;
    }

    return [
      {
        label: 'Kho vận',
        icon: Warehouse,
        items: warehouseStaffTasks.filter(({ permission }) =>
          user?.permissions.includes(permission),
        ),
      },
      ...personal,
    ];
  }, [location?.kind, managedKind, staff, user, warehouseStaff]);
  const activeHref = navigation
    .flatMap((group) => group.items)
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((left, right) => right.href.length - left.href.length)[0]?.href;

  useEffect(() => {
    const activeGroup = navigation.find(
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
  }, [activeHref, navigation]);

  const toggleGroup = (label: string) => {
    setOpenGroups((current) => ({ ...current, [label]: !current[label] }));
  };

  useLayoutEffect(() => {
    if (navigationRef.current) {
      navigationRef.current.scrollTop = sidebarState.get(sidebarKey)?.scrollTop ?? 0;
    }
  }, [sidebarKey]);

  useEffect(() => {
    if (sidebarKey) {
      sidebarState.set(sidebarKey, {
        scrollTop: sidebarState.get(sidebarKey)?.scrollTop ?? 0,
        groups: openGroups,
      });
    }
  }, [sidebarKey, openGroups]);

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
        {managed ? (
          <Link
            className="sidebar-link mb-4 items-start py-3"
            href={managedWorkspaceHome(managed.kind)}
            onClick={onClose}
          >
            <Store aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 wrap-anywhere whitespace-normal">
              <strong className="block">{managed.name}</strong>
              <small className="text-muted">
                {managed.kind === 'branches' ? 'Quản lý chi nhánh' : 'Quản lý kho'}
              </small>
            </span>
          </Link>
        ) : staff ? (
          <Link
            className="sidebar-link mb-4 items-start py-3"
            href={warehouseStaff ? staffRoutes.warehouse : staffRoutes.checkIn}
            onClick={onClose}
          >
            {warehouseStaff ? <Warehouse aria-hidden="true" /> : <Store aria-hidden="true" />}
            <span className="min-w-0 wrap-anywhere whitespace-normal">
              <strong className="block">{workLocation?.name ?? 'DH Kiot'}</strong>
              <small className="text-muted">{warehouseStaff ? 'Nhân viên kho' : 'Nhân viên'}</small>
            </span>
          </Link>
        ) : (
          <WorkspaceLocationSwitcher />
        )}
        <nav
          className="sidebar-navigation"
          ref={navigationRef}
          onScroll={(event) => {
            if (sidebarKey) {
              sidebarState.set(sidebarKey, {
                scrollTop: event.currentTarget.scrollTop,
                groups: openGroups,
              });
            }
          }}
        >
          {navigation.map((group) => {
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
              href={managed ? appRoutes.accountSecurity : staff ? staffRoutes.profile : '/account'}
              onClick={() => {
                setAccountOpen(false);
                onClose();
              }}
            >
              <UserCircle aria-hidden="true" />
              <span>{managed ? 'Bảo mật' : 'Tài khoản'}</span>
            </Link>
            {!staff && !managed && user && canAccessWorkspacePage(user, '/account/billing') ? (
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
            ) : null}
            {!staff && !managed && configuration ? (
              <Link
                className="sidebar-link"
                href={configuration}
                onClick={() => {
                  setAccountOpen(false);
                  onClose();
                }}
              >
                <Settings aria-hidden="true" />
                <span>Cấu hình</span>
              </Link>
            ) : null}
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
