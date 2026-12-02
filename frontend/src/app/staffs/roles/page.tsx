'use client';

import { useActionConfirmation } from '@/components/ui/action-feedback';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
  Copy,
  Eye,
  Factory,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { getCurrentUser } from '@/features/auth/auth.api';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  deleteResource,
  getResource,
  listResource,
  replaceResource,
  updateResource,
} from '@/features/workspace/retail.api';

import styles from './roles.module.css';

type Permission = { code: string; name: string; description?: string | null };
type RolePermission = { permissions: Permission };
type Group = { title: string; codes: string[] };
type Section = { title: string; description: string; icon: typeof ShieldCheck; groups: Group[] };

function getRolePermissions(roleId: string) {
  return getResource<RolePermission[]>(`/roles/${roleId}/permissions`);
}

async function listAll(resource: string, filters: Record<string, string> = {}) {
  const firstPage = await listResource(resource, { ...filters, page: 1, limit: 100 });
  const items = [...firstPage.data];

  for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
    const result = await listResource(resource, { ...filters, page, limit: 100 });

    items.push(...result.data);
  }

  return items;
}

const sections: Section[] = [
  {
    title: 'Bán hàng',
    description: 'Tạo đơn, chăm sóc khách, thu tiền và đứng ca tại cửa hàng.',
    icon: ShoppingBag,
    groups: [
      { title: 'Đơn hàng', codes: ['orders.read', 'orders.write', 'pos.pay', 'returns.write'] },
      {
        title: 'Khách hàng, khuyến mãi & hoàn hàng',
        codes: ['customers.write', 'promotions.read', 'returns.read'],
      },
      { title: 'Ca thu ngân', codes: ['cash-settlements.close', 'cash-settlements.read'] },
    ],
  },
  {
    title: 'Quản lý',
    description: 'Duyệt, sửa, hủy, xem báo cáo và quản lý nhân sự, hàng hoá, chi nhánh.',
    icon: ShieldCheck,
    groups: [
      {
        title: 'Đơn hàng & hoàn hàng',
        codes: ['orders.read', 'orders.cancel', 'payments.read', 'returns.confirm'],
      },
      {
        title: 'Tiền & báo cáo',
        codes: ['reports.cashflow', 'cash-settlements.read', 'cashbook.write'],
      },
      {
        title: 'Nhân viên & lịch làm',
        codes: [
          'users.read',
          'users.write',
          'users.status',
          'employee-schedules.read',
          'employee-schedules.write',
          'holidays.write',
        ],
      },
      {
        title: 'Hàng hoá & khuyến mãi',
        codes: ['products.write', 'categories.write', 'promotions.write', 'customers.status'],
      },
      {
        title: 'Chi nhánh, kho & nhà cung cấp',
        codes: [
          'branches.read',
          'branches.write',
          'suppliers.read',
          'suppliers.write',
          'stock-adjustments.confirm',
        ],
      },
      { title: 'Gói dịch vụ', codes: ['subscriptions.read', 'subscriptions.renew'] },
    ],
  },
  {
    title: 'Vận chuyển & kho',
    description: 'Đóng đơn, giao cho đơn vị vận chuyển hoặc shipper, xuất / nhập / chuyển kho.',
    icon: Truck,
    groups: [
      {
        title: 'Đóng đơn & xuất kho',
        codes: ['orders.complete', 'deliveries.start'],
      },
      {
        title: 'Giao hàng',
        codes: ['deliveries.assign', 'deliveries.my'],
      },
      {
        title: 'Nhập, chuyển & điều chỉnh kho',
        codes: [
          'stock-transfers.read',
          'stock-transfers.write',
          'returns.receive',
          'inventory.write',
        ],
      },
    ],
  },
  {
    title: 'Xưởng sản xuất',
    description:
      'Đặt xưởng làm hàng còn thiếu, nhận hàng xưởng giao; tài khoản của nhân viên xưởng.',
    icon: Factory,
    groups: [
      {
        title: 'Phía cửa hàng / kho',
        codes: ['purchases.read', 'purchases.write', 'purchases.complete'],
      },
      {
        title: 'Nhân viên xưởng',
        codes: ['purchases.confirm'],
      },
    ],
  },
  {
    title: 'Khác',
    description:
      'Quyền dành cho tính năng sắp có (kênh bán, đóng hàng) và các quyền nhân viên chưa xếp nhóm. Thường không cần chọn.',
    icon: Boxes,
    groups: [
      {
        title: 'Đóng hàng',
        codes: ['packing.create', 'packing.read', 'packing.update', 'packing.confirm'],
      },
      {
        title: 'Kênh bán (Shopee)',
        codes: ['shopee.create', 'shopee.delete', 'shopee.read', 'shopee.update'],
      },
      {
        title: 'Nhân viên - Danh sách',
        codes: ['users.role', 'users.write'],
      },
    ],
  },
];

const labels: Record<string, string> = {
  'inventory.read': 'Xem tồn kho',
  'inventory.export': 'Xuất báo cáo tồn kho',
  'data.cost.read': 'Xem giá nhập và giá vốn',
  'data.profit.read': 'Xem lợi nhuận',
  'stock-transfers.check': 'Kiểm tra phiếu chuyển kho',
  'stock-transfers.send': 'Xuất hàng chuyển kho',
  'stock-transfers.receive': 'Nhận hàng chuyển kho',
  'customers.read': 'Xem danh sách khách hàng',
  'pos.read': 'Mở màn hình bán tại quầy',
  'pos.calculate': 'Tính tiền đơn tại quầy',
  'pos.promotion': 'Áp dụng khuyến mãi tại quầy',
  'orders.read': 'Xem đơn hàng',
  'orders.write': 'Tạo đơn',
  'pos.pay': 'Thu tiền mặt tại quầy',
  'returns.write': 'Tạo phiếu hoàn hàng',
  'customers.write': 'Sửa thông tin khách hàng',
  'promotions.read': 'Xem danh sách khuyến mãi',
  'returns.read': 'Xem phiếu hoàn hàng',
  'cash-settlements.close': 'Mở két và chốt két cuối ngày',
  'cash-settlements.read': 'Xem mọi ca thu ngân của chi nhánh',
  'orders.cancel': 'Sửa và huỷ đơn',
  'payments.read': 'Xác nhận tiền shipper nộp lại',
  'returns.confirm': 'Kiểm và huỷ phiếu hoàn hàng',
  'reports.cashflow': 'Xem Tổng quan và Sổ thu chi',
  'cashbook.write': 'Trả công nợ nhà cung cấp / xưởng',
  'users.read': 'Xem danh sách nhân viên',
  'users.write': 'Thêm và sửa nhân viên, cấp / khoá tài khoản',
  'users.status': 'Đổi trạng thái nhân viên',
  'employee-schedules.read': 'Xem lịch của mọi người, mọi nơi',
  'employee-schedules.write': 'Xếp lịch làm',
  'holidays.write': 'Quản lý ngày lễ',
  'products.write': 'Quản lý sản phẩm, giá',
  'categories.write': 'Quản lý danh mục và thương hiệu',
  'promotions.write': 'Quản lý khuyến mãi',
  'customers.status': 'Đổi trạng thái khách hàng',
  'branches.read': 'Xem mọi chi nhánh và kho',
  'branches.write': 'Quản lý chi nhánh và kho',
  'suppliers.read': 'Xem nhà cung cấp / xưởng',
  'suppliers.write': 'Quản lý nhà cung cấp / xưởng',
  'stock-adjustments.confirm': 'Duyệt điều chỉnh tồn kho (kiểm kê)',
  'subscriptions.read': 'Xem gói dịch vụ đang dùng',
  'subscriptions.renew': 'Nâng cấp / gia hạn gói (trả tiền)',
  'orders.complete': 'Đóng đơn tại kho',
  'deliveries.start': 'Bắt đầu vận chuyển (trừ tồn kho)',
  'deliveries.assign': 'Điều phối giao hàng',
  'deliveries.my': 'Là shipper',
  'stock-transfers.read': 'Xem phiếu nhập / chuyển / điều chỉnh',
  'stock-transfers.write': 'Lập và xử lý phiếu kho',
  'returns.receive': 'Nhận hàng vào kho',
  'inventory.write': 'Thiết lập tồn kho',
  'purchases.read': 'Xem yêu cầu sản xuất và danh sách cần sản xuất',
  'purchases.write': 'Quản lý yêu cầu sản xuất',
  'purchases.complete': 'Nhận hàng xưởng giao',
  'purchases.confirm': 'Tạo phiếu giao hàng từ xưởng',
  'packing.create': 'Tạo mới',
  'packing.read': 'Xem',
  'packing.update': 'Sửa',
  'packing.confirm': 'Xác nhận đã đóng hàng',
  'shopee.create': 'Tạo mới',
  'shopee.delete': 'Xóa',
  'shopee.read': 'Xem',
  'shopee.update': 'Sửa',
  'users.role': 'Gán vai trò',
};

const descriptions: Record<string, string> = {
  'orders.complete': 'Khoá hàng cho đơn; không sửa được giá hay dòng hàng',
  'deliveries.start':
    'Bấm “Bắt đầu vận chuyển” ở đơn hàng. Chỉ làm được tại kho xuất mình được phân công.',
  'deliveries.assign':
    'Giao cho ĐVVC / gán và đổi shipper, ghi nhật trình, báo giao không thành, xem mọi lần giao',
  'deliveries.my': 'Có tên trong danh sách chọn shipper; xác nhận lấy hàng, giao xong, thu tiền',
  'stock-transfers.write': 'Tạo, soạn, đóng gói, xuất và huỷ phiếu chuyển kho',
  'inventory.write': 'Thêm / bỏ sản phẩm khỏi kho, đặt mức tồn tối thiểu',
  'purchases.write': 'Tạo, gửi xưởng, chuyển trạng thái, xoá bản nháp',
  'purchases.complete': 'Bước làm tăng tồn kho và công nợ xưởng',
  'purchases.confirm': 'Tài khoản phải gắn với một xưởng; chỉ thấy yêu cầu của xưởng mình',
};

function permissionLabel(permission: Permission) {
  return labels[permission.code] ?? permission.name;
}

function completeSections(permissions: Permission[]): Section[] {
  const known = new Set(
    sections.flatMap((section) => section.groups.flatMap((group) => group.codes)),
  );
  const extra = new Map<string, string[]>();

  for (const permission of permissions) {
    if (!known.has(permission.code)) {
      const resource = permission.code.split('.')[0]!;
      const codes = extra.get(resource) ?? [];

      codes.push(permission.code);
      extra.set(resource, codes);
    }
  }

  const groups = [...extra]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([title, codes]) => ({ title, codes }));

  return groups.length
    ? [
        ...sections,
        {
          title: 'Quyền bổ sung',
          description: 'Các quyền còn lại theo mã chức năng.',
          icon: ShieldCheck,
          groups,
        },
      ]
    : sections;
}

function RolePermissionsList({ grants }: { grants: RolePermission[] }) {
  const available = new Map(grants.map(({ permissions }) => [permissions.code, permissions]));
  const seen = new Set<string>();

  return (
    <div className={styles.readOnlyGroups}>
      {completeSections([...available.values()]).map((section) => {
        const permissions = section.groups
          .flatMap(({ codes }) => codes)
          .flatMap((code) => {
            const permission = available.get(code);

            if (!permission || seen.has(code)) {
              return [];
            }

            seen.add(code);

            return [permission];
          });

        return permissions.length ? (
          <section className={styles.readOnlyGroup} key={section.title}>
            <h3>
              {section.title} <small>{permissions.length}</small>
            </h3>
            <ul>
              {permissions.map((permission) => {
                const label = permissionLabel(permission).trim();
                const description = permission.description?.trim();
                const displayName =
                  label && label !== permission.code
                    ? label
                    : description && description !== permission.code
                      ? description
                      : 'Quyền chưa có tên hiển thị';

                return (
                  <li className="detail-text" key={permission.code}>
                    <strong>{displayName}</strong>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

function PermissionGroupCheckbox({
  codes,
  selected,
  grantable,
  onToggle,
}: {
  codes: string[];
  selected: string[];
  grantable: ReadonlySet<string>;
  onToggle: (codes: string[]) => void;
}) {
  const selectedCount = codes.filter((code) => selected.includes(code)).length;
  const allSelected = codes.length > 0 && selectedCount === codes.length;

  return (
    <input
      checked={allSelected}
      disabled={!codes.some((code) => grantable.has(code))}
      onChange={() => onToggle(codes)}
      ref={(input) => {
        if (input) {
          input.indeterminate = selectedCount > 0 && !allSelected;
        }
      }}
      type="checkbox"
    />
  );
}

export default function StaffRolesPage() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sectionIndex, setSectionIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [roleSearch, setRoleSearch] = useState('');
  const [viewingRoleId, setViewingRoleId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [loadingRoleId, setLoadingRoleId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const createdRoleId = useRef<string | null>(null);
  const client = useQueryClient();
  const sessionUser = useAuthStore((state) => state.session?.user);
  const sessionPermissions = sessionUser?.permissions ?? [];
  const canWriteRoles = sessionPermissions.includes('roles.write');
  const canEditRoles = canWriteRoles && sessionPermissions.includes('roles.permissions');
  const canManageSystemRoles =
    sessionUser &&
    !sessionUser.branchId &&
    !sessionUser.managedLocation &&
    !sessionUser.workLocation;
  const currentUser = useQuery({
    queryKey: ['staff-role-current-user'],
    queryFn: getCurrentUser,
    enabled: open,
    staleTime: 0,
  });
  const roles = useQuery({
    queryKey: ['roles', 'all', 'summary'],
    queryFn: () => listAll('roles', { includeSummary: 'true' }),
  });
  const permissions = useQuery({
    queryKey: ['permissions'],
    queryFn: () => listAll('permissions'),
    enabled: open,
  });
  const allRoles = roles.data ?? [];
  const permissionScope = allRoles.find((role) => role.id === editingRoleId)?.permissionScope;
  const grantable = new Set(
    (currentUser.data?.permissions ?? []).filter(
      (code) => !Array.isArray(permissionScope) || permissionScope.includes(code),
    ),
  );
  const visibleRoles = allRoles.filter((role) =>
    `${role.name ?? ''} ${role.code ?? ''}`
      .toLocaleLowerCase('vi')
      .includes(roleSearch.trim().toLocaleLowerCase('vi')),
  );
  const viewingRole = allRoles.find((role) => role.id === viewingRoleId);
  const viewedPermissions = useQuery({
    queryKey: ['role-summaries', 'permissions', viewingRoleId],
    enabled: Boolean(viewingRole),
    queryFn: () => getRolePermissions(viewingRoleId!),
  });
  const available = new Map(
    (permissions.data ?? []).map((item) => [String(item.code), item as unknown as Permission]),
  );
  const permissionSections = completeSections([...available.values()]);
  const activeSection = permissionSections[sectionIndex] ?? permissionSections[0]!;
  const keyword = search.trim().toLocaleLowerCase('vi');
  const displayedGroups = keyword
    ? permissionSections.flatMap((section) =>
        section.groups.map((group) => ({ ...group, title: `${section.title} · ${group.title}` })),
      )
    : activeSection.groups;
  const matchingGroups = displayedGroups
    .map(({ title, codes }) => ({
      title,
      codes: codes.filter((code) => {
        const permission = available.get(code);

        return Boolean(
          permission &&
          `${code} ${permissionLabel(permission)} ${permission.description ?? ''}`
            .toLocaleLowerCase('vi')
            .includes(keyword),
        );
      }),
    }))
    .filter(({ codes }) => codes.length);
  const visibleCodes = [...new Set(matchingGroups.flatMap(({ codes }) => codes))];
  const hasLockedPermissions =
    currentUser.isSuccess && visibleCodes.some((code) => !grantable.has(code));

  const create = useMutation({
    meta: { successMessage: editingRoleId ? 'Đã cập nhật vai trò.' : 'Đã thêm vai trò.' },
    mutationFn: async () => {
      if (editingRoleId) {
        await updateResource('roles', editingRoleId, {
          name: name.trim(),
          description: description.trim() || null,
          permissionCodes: selected,
        });

        return;
      }

      if (!createdRoleId.current) {
        const role = await createResource('roles', {
          name: name.trim(),
          description: description.trim() || null,
        });

        createdRoleId.current = role.id;
      }

      await replaceResource(`/roles/${createdRoleId.current}/permissions`, {
        permissionCodes: selected,
      });
    },
    onSuccess: async () => {
      closeModal();
      await Promise.all([
        client.invalidateQueries({ queryKey: ['roles'] }),
        client.invalidateQueries({ queryKey: ['role-summaries'] }),
      ]);
    },
    onError: async () => {
      if (createdRoleId.current) {
        await client.invalidateQueries({ queryKey: ['roles'] });
      }
    },
  });
  const confirmAction = useActionConfirmation();
  const remove = useMutation({
    meta: { successMessage: 'Đã xóa vai trò.' },
    mutationFn: (id: string) => deleteResource('roles', id),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        client.invalidateQueries({ queryKey: ['roles'] }),
        client.invalidateQueries({ queryKey: ['role-summaries'] }),
      ]);
    },
  });

  async function openEdit(role: (typeof allRoles)[number]) {
    setActionError('');
    setLoadingRoleId(role.id);

    try {
      const grants = await getRolePermissions(role.id);

      setEditingRoleId(role.id);
      setName(String(role.name));
      setDescription(String(role.description ?? ''));
      setSelected(grants.map(({ permissions }) => permissions.code));
      setSectionIndex(0);
      setSearch('');
      setOpen(true);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Không tải được quyền của vai trò.');
    } finally {
      setLoadingRoleId(null);
    }
  }

  function confirmDelete(id: string, roleName: string) {
    confirmAction({
      title: 'Xóa vai trò?',
      description: `Vai trò “${roleName}” sẽ bị xóa vĩnh viễn.`,
      onConfirm: async () => {
        setActionError('');
        await remove.mutateAsync(id);
      },
    });
  }

  function closeModal() {
    setOpen(false);
    setName('');
    setDescription('');
    setSearch('');
    setSelected([]);
    setSectionIndex(0);
    setEditingRoleId(null);
    createdRoleId.current = null;
    create.reset();
  }

  function copySystemRole(role: (typeof allRoles)[number], grants: RolePermission[]) {
    setViewingRoleId(null);
    setName(`${String(role.name)} - bản sao`.slice(0, 100));
    setDescription(String(role.description ?? ''));
    setSelected(
      grants
        .map(({ permissions }) => permissions.code)
        .filter((code) => sessionPermissions.includes(code)),
    );
    setOpen(true);
  }

  function toggleCodes(codes: string[]) {
    const allowedCodes = codes.filter((code) => grantable.has(code));

    if (allowedCodes.length === 0) {
      return;
    }

    setSelected((current) => {
      const allSelected = allowedCodes.every((code) => current.includes(code));

      return allSelected
        ? current.filter((code) => !allowedCodes.includes(code))
        : [...new Set([...current, ...allowedCodes])];
    });
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Phân quyền">
      <div className="ikiot-inner-page staffs-page staffs-roles-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          <a className="breadcrumb-home" href="/staffs">
            Nhân viên
          </a>
          <span>›</span>Phân quyền
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Vai trò & phân quyền</h1>
            <p>Quản lý vai trò và quyền truy cập của nhân viên.</p>
          </div>
          {canEditRoles ? (
            <div className="ikiot-heading-actions">
              <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
                <Plus className="size-4" />
                Thêm vai trò
              </button>
            </div>
          ) : null}
        </div>
        {roles.isError ? (
          <p className="error-block" role="alert">
            {roles.error.message}
          </p>
        ) : null}
        {actionError ? (
          <p className="error-block" role="alert">
            {actionError}
          </p>
        ) : null}
        {roles.isPending ? <p role="status">Đang tải vai trò...</p> : null}
        {roles.isSuccess && allRoles.length === 0 ? (
          <section className={styles.empty}>
            <ShieldCheck size={40} strokeWidth={1.8} />
            <h2>Chưa có vai trò nào</h2>
            <p>
              Nhân viên phải được gán một vai trò khi tạo tài khoản, nên hãy tạo
              <br /> ít nhất một vai trò trước khi thêm nhân viên.
            </p>
            {canEditRoles ? (
              <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
                Tạo vai trò đầu tiên
              </button>
            ) : null}
          </section>
        ) : null}
        {allRoles.length > 0 ? (
          <section className={styles.roleList} aria-label="Danh sách vai trò">
            <input
              aria-label="Tìm vai trò"
              className={styles.roleSearch}
              onChange={(event) => setRoleSearch(event.target.value)}
              placeholder="Tìm theo tên hoặc mã vai trò"
              value={roleSearch}
            />
            <div className={styles.tableWrap}>
              <table className={styles.roleTable}>
                <thead>
                  <tr>
                    <th>Vai trò</th>
                    <th>Quyền</th>
                    <th>Đang dùng</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRoles.map((role) => {
                    const permissionCodes = Array.isArray(role.permissionCodes)
                      ? role.permissionCodes
                      : [];
                    const userCount = typeof role.userCount === 'number' ? role.userCount : null;
                    const isSystem = role.isSystem === true || role.code === 'MANAGER';
                    const canManageRole = !isSystem || canManageSystemRoles;
                    const isOwnerRole = role.code === 'MANAGER';
                    const canEdit = canEditRoles && canManageRole && !isOwnerRole;
                    const canDelete = canWriteRoles && canManageRole && !isOwnerRole;
                    const roleName = String(role.name);

                    return (
                      <tr key={role.id}>
                        <td>
                          <div className={styles.roleIdentity}>
                            {canEdit && !isSystem ? (
                              <strong>{roleName}</strong>
                            ) : (
                              <button
                                aria-label={`Xem quyền ${roleName}`}
                                className={styles.roleViewButton}
                                disabled={Boolean(loadingRoleId)}
                                onClick={() => setViewingRoleId(role.id)}
                                type="button"
                              >
                                {roleName}
                                <Eye aria-hidden="true" size={14} />
                              </button>
                            )}
                            {isSystem ? <small>Hệ thống</small> : null}
                          </div>
                        </td>
                        <td>
                          <div className={styles.badges}>
                            {sections.map((section) => {
                              const codes = [
                                ...new Set(section.groups.flatMap((group) => group.codes)),
                              ];
                              const count = codes.filter((code) =>
                                permissionCodes.includes(code),
                              ).length;
                              const Icon = section.icon;

                              return count > 0 ? (
                                <span className={styles.badge} key={section.title}>
                                  <Icon size={12} /> {section.title} {count}/{codes.length}
                                </span>
                              ) : null;
                            })}
                            <span className={styles.permissionCount}>
                              {permissionCodes.length} quyền
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={styles.usage}>
                            <Users size={15} /> {userCount ?? '—'} tài khoản
                          </span>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              aria-label={`Sửa vai trò ${roleName}`}
                              disabled={!canEdit || Boolean(loadingRoleId)}
                              onClick={() => void openEdit(role)}
                              title={
                                isOwnerRole
                                  ? 'Vai trò quản lý toàn chuỗi được bảo vệ'
                                  : canEdit
                                    ? 'Sửa vai trò'
                                    : 'Cần quyền chỉnh sửa vai trò'
                              }
                              type="button"
                            >
                              <Pencil aria-hidden="true" size={15} />
                            </button>
                            <button
                              aria-label={`Xóa vai trò ${roleName}`}
                              disabled={!canDelete || remove.isPending || Boolean(loadingRoleId)}
                              onClick={() => confirmDelete(role.id, roleName)}
                              title={
                                isOwnerRole
                                  ? 'Vai trò quản lý toàn chuỗi được bảo vệ'
                                  : canDelete
                                    ? 'Xóa vai trò'
                                    : 'Cần quyền xóa vai trò'
                              }
                              type="button"
                            >
                              <Trash2 aria-hidden="true" className={styles.deleteIcon} size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {visibleRoles.length === 0 ? (
                    <tr>
                      <td colSpan={4}>Không tìm thấy vai trò phù hợp.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>
      {viewingRole ? (
        <Modal
          open
          description={viewingRole.isSystem === true ? 'Vai trò hệ thống' : 'Vai trò tùy chỉnh'}
          onClose={() => setViewingRoleId(null)}
          title={`Quyền của ${String(viewingRole.name)}`}
        >
          {viewedPermissions.isPending ? <p role="status">Đang tải quyền…</p> : null}
          {viewedPermissions.isError ? (
            <p className="field-error" role="alert">
              {viewedPermissions.error.message}
            </p>
          ) : null}
          {viewedPermissions.isSuccess && viewedPermissions.data.length === 0 ? (
            <p className="text-muted">Vai trò này chưa được cấp quyền.</p>
          ) : null}
          {viewedPermissions.data?.length ? (
            <RolePermissionsList grants={viewedPermissions.data} />
          ) : null}
          {viewingRole.isSystem === true && canEditRoles && viewedPermissions.isSuccess ? (
            <div className={styles.footer}>
              <button
                className="btn"
                onClick={() => copySystemRole(viewingRole, viewedPermissions.data)}
                type="button"
              >
                <Copy aria-hidden="true" size={16} /> Tạo bản sao
              </button>
            </div>
          ) : null}
        </Modal>
      ) : null}
      <Modal
        className={styles.dialog}
        description={
          editingRoleId
            ? 'Quyền đã lưu được áp dụng vào lần truy cập tiếp theo.'
            : 'Chọn các quyền sẽ được cấp cho nhân viên giữ vai trò này.'
        }
        onClose={closeModal}
        open={open}
        title={editingRoleId ? 'Sửa vai trò' : 'Thêm vai trò'}
      >
        <div className={styles.editorBody}>
          <div className={styles.formRow}>
            <label>
              <span>
                Tên vai trò <em aria-hidden="true">*</em>
              </span>
              <input
                autoFocus
                aria-required="true"
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
                placeholder="VD: Thu ngân"
                value={name}
              />
            </label>
            <label>
              <span>Mô tả</span>
              <input
                maxLength={2000}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="VD: Đứng quầy, tạo đơn và thu tiền tại chi nhánh"
                value={description}
              />
            </label>
          </div>
          <h3 className={styles.permissionIntro}>Quyền truy cập</h3>
          <div className={styles.permissionLayout}>
            <aside className={styles.sectionList} aria-label="Nhóm quyền">
              <div className={styles.sectionButtons}>
                {permissionSections.map((section, index) => {
                  const Icon = section.icon;
                  const codes = [...new Set(section.groups.flatMap((group) => group.codes))].filter(
                    (code) => available.has(code),
                  );

                  return (
                    <button
                      aria-pressed={!keyword && sectionIndex === index}
                      className={`${styles.sectionButton} ${sectionIndex === index ? styles.active : ''}`}
                      key={section.title}
                      onClick={() => {
                        setSectionIndex(index);
                        setSearch('');
                      }}
                      type="button"
                    >
                      <Icon size={19} />
                      <span>{section.title}</span>
                      <b
                        className={
                          codes.some((code) => selected.includes(code)) ? 'text-primary' : undefined
                        }
                      >
                        {codes.filter((code) => selected.includes(code)).length}/{codes.length}
                      </b>
                    </button>
                  );
                })}
              </div>
            </aside>
            <div className={styles.permissionPanel}>
              <div className={styles.panelHeading}>
                <div>
                  {keyword ? (
                    <Search size={19} />
                  ) : (
                    (() => {
                      const Icon = activeSection.icon;

                      return <Icon size={19} />;
                    })()
                  )}
                  <strong>{keyword ? 'Kết quả tìm quyền' : activeSection.title}</strong>
                </div>
                <div className={styles.panelActions}>
                  <label className={styles.search}>
                    <Search size={17} />
                    <input
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Tìm quyền trong mọi nhóm..."
                      value={search}
                    />
                  </label>
                  {!keyword ? (
                    <label className={styles.selectAll}>
                      <PermissionGroupCheckbox
                        codes={visibleCodes}
                        grantable={grantable}
                        onToggle={toggleCodes}
                        selected={selected}
                      />
                      {hasLockedPermissions ? 'Chọn quyền có thể thay đổi' : 'Chọn cả nhóm'}
                    </label>
                  ) : null}
                </div>
              </div>
              {!keyword ? (
                <p className={styles.panelDescription}>{activeSection.description}</p>
              ) : null}
              {hasLockedPermissions ? (
                <p className={styles.panelDescription}>
                  Các quyền bị khóa nằm ngoài phạm vi của vai trò hoặc tài khoản của bạn.
                </p>
              ) : null}
              {permissions.isPending ? <p role="status">Đang tải quyền...</p> : null}
              {currentUser.isPending ? <p role="status">Đang kiểm tra quyền của bạn...</p> : null}
              {currentUser.isError ? (
                <p className="field-error" role="alert">
                  {currentUser.error.message}
                </p>
              ) : null}
              {permissions.isError ? (
                <p className="field-error" role="alert">
                  {permissions.error.message}
                </p>
              ) : null}
              {permissions.isSuccess && !matchingGroups.length ? (
                <p className="text-muted text-sm">Không tìm thấy quyền phù hợp.</p>
              ) : null}
              <div className={styles.groupGrid}>
                {matchingGroups.map(({ title, codes }) => (
                  <div className={styles.group} key={title}>
                    <label className={styles.groupHeader}>
                      <PermissionGroupCheckbox
                        codes={codes}
                        grantable={grantable}
                        onToggle={toggleCodes}
                        selected={selected}
                      />
                      <strong>{title}</strong>
                      <span>
                        {codes.filter((code) => selected.includes(code)).length}/{codes.length}
                      </span>
                    </label>
                    <div className={styles.groupItems}>
                      {codes.map((code) => {
                        const permission = available.get(code)!;

                        return (
                          <label className={styles.permissionItem} key={code}>
                            <input
                              checked={selected.includes(code)}
                              disabled={!grantable.has(code)}
                              onChange={() => toggleCodes([code])}
                              type="checkbox"
                            />
                            <span>
                              {permissionLabel(permission)}
                              {permission.description ? (
                                <small>{descriptions[code] ?? permission.description}</small>
                              ) : descriptions[code] ? (
                                <small>{descriptions[code]}</small>
                              ) : null}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {create.isError ? (
            <p className="field-error" role="alert">
              {create.error.message}
            </p>
          ) : null}
        </div>
        <div className={styles.footer}>
          <div className={styles.selection}>
            <strong>{selected.length} quyền đã chọn</strong>
            <button
              className={styles.clearSelection}
              disabled={!selected.some((code) => grantable.has(code))}
              onClick={() =>
                setSelected((current) => current.filter((code) => !grantable.has(code)))
              }
              type="button"
            >
              Bỏ chọn hết
            </button>
          </div>
          <div className={styles.footerActions}>
            <button className="btn" onClick={closeModal} type="button">
              Hủy
            </button>
            <button
              className="btn btn-primary"
              disabled={
                !name.trim() ||
                !currentUser.isSuccess ||
                !permissions.isSuccess ||
                create.isPending ||
                (!editingRoleId && selected.length === 0)
              }
              onClick={() => create.mutate()}
              type="button"
            >
              {editingRoleId ? <Pencil size={16} /> : <Plus size={16} />}
              {editingRoleId ? 'Lưu thay đổi' : 'Tạo vai trò'}
            </button>
          </div>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
