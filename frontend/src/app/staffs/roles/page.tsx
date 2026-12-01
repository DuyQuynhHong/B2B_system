'use client';

import { useActionConfirmation } from '@/components/ui/action-feedback';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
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
type RoleSummary = { codes: string[]; users: number | null };
type Group = { title: string; codes: string[] };
type Section = { title: string; description: string; icon: typeof ShieldCheck; groups: Group[] };

async function listAll(resource: string) {
  const firstPage = await listResource(resource, { page: 1, limit: 100 });
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, firstPage.meta.totalPages - 1) }, (_, index) =>
      listResource(resource, { page: index + 2, limit: 100 }),
    ),
  );

  return [firstPage, ...remainingPages].flatMap((page) => page.data);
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

export default function StaffRolesPage() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sectionIndex, setSectionIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [roleSearch, setRoleSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [loadingRoleId, setLoadingRoleId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const createdRoleId = useRef<string | null>(null);
  const client = useQueryClient();
  const sessionPermissions = useAuthStore((state) => state.session?.user.permissions ?? []);
  const currentUser = useQuery({
    queryKey: ['staff-role-current-user'],
    queryFn: getCurrentUser,
    enabled: open,
    staleTime: 0,
  });
  const grantable = new Set(currentUser.data?.permissions ?? []);
  const roles = useQuery({ queryKey: ['roles', 'all'], queryFn: () => listAll('roles') });
  const permissions = useQuery({
    queryKey: ['permissions'],
    queryFn: () => listAll('permissions'),
    enabled: open,
  });
  const customRoles = roles.data?.filter((role) => role.isSystem !== true) ?? [];
  const visibleRoles = customRoles.filter((role) =>
    String(role.name).toLocaleLowerCase('vi').includes(roleSearch.trim().toLocaleLowerCase('vi')),
  );
  const summaries = useQuery({
    queryKey: ['role-summaries', customRoles.map((role) => role.id)],
    enabled: customRoles.length > 0,
    queryFn: async () => {
      const entries = await Promise.all(
        customRoles.map(async (role) => {
          const grants = await getResource<RolePermission[]>(`/roles/${role.id}/permissions`);
          let users: number | null = null;

          if (sessionPermissions.includes('users.read')) {
            const result = await listResource('users', { roleId: role.id, limit: 1 });

            users = result.meta.total;
          }

          return [
            role.id,
            { codes: grants.map((grant) => grant.permissions.code), users },
          ] as const;
        }),
      );

      return Object.fromEntries(entries) as Record<string, RoleSummary>;
    },
  });
  const available = new Map(
    (permissions.data ?? []).map((item) => [String(item.code), item as unknown as Permission]),
  );
  const total = sections.reduce(
    (count, section) =>
      count +
      section.groups.reduce(
        (sum, group) => sum + group.codes.filter((code) => available.has(code)).length,
        0,
      ),
    0,
  );
  const selectedCount = sections.reduce(
    (count, section) =>
      count +
      section.groups.reduce(
        (sum, group) =>
          sum + group.codes.filter((code) => available.has(code) && selected.includes(code)).length,
        0,
      ),
    0,
  );
  const activeSection = sections[sectionIndex];
  const activeCodes = [...new Set(activeSection.groups.flatMap((group) => group.codes))].filter(
    (code) => available.has(code) && grantable.has(code),
  );

  const create = useMutation({
    meta: { successMessage: editingRoleId ? 'Đã cập nhật vai trò.' : 'Đã thêm vai trò.' },
    mutationFn: async () => {
      if (editingRoleId) {
        await updateResource('roles', editingRoleId, {
          name: name.trim(),
          description: description.trim() || null,
        });
      } else if (!createdRoleId.current) {
        const role = await createResource('roles', {
          name: name.trim(),
          description: description.trim() || null,
        });

        createdRoleId.current = role.id;
      }

      await replaceResource(`/roles/${editingRoleId ?? createdRoleId.current}/permissions`, {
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

  async function openEdit(id: string) {
    const role = customRoles.find((item) => item.id === id);

    if (!role) {
      return;
    }

    setActionError('');
    setLoadingRoleId(id);

    try {
      const grants = await getResource<RolePermission[]>(`/roles/${id}/permissions`);

      setEditingRoleId(id);
      setName(String(role.name));
      setDescription(String(role.description ?? ''));
      setSelected(grants.map((grant) => grant.permissions.code));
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
          <button
            className={`btn btn-primary ${styles.addButton}`}
            onClick={() => setOpen(true)}
            type="button"
          >
            <Plus className="size-4" />
            Thêm vai trò
          </button>
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Vai trò & phân quyền</h1>
            <p>Tạo vai trò của riêng cửa hàng và chọn những gì mỗi vai trò được làm</p>
          </div>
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
        {roles.isSuccess && customRoles.length === 0 ? (
          <section className={styles.empty}>
            <ShieldCheck size={40} strokeWidth={1.8} />
            <h2>Chưa có vai trò nào</h2>
            <p>
              Nhân viên phải được gán một vai trò khi tạo tài khoản, nên hãy tạo
              <br /> ít nhất một vai trò trước khi thêm nhân viên.
            </p>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              Tạo vai trò đầu tiên
            </button>
          </section>
        ) : null}
        {customRoles.length > 0 ? (
          <section className={styles.roleList} aria-label="Danh sách vai trò">
            <input
              aria-label="Tìm vai trò"
              className={styles.roleSearch}
              onChange={(event) => setRoleSearch(event.target.value)}
              placeholder="Tìm vai trò..."
              value={roleSearch}
            />
            {summaries.isError ? (
              <p className="error-block" role="alert">
                {summaries.error.message}
              </p>
            ) : null}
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
                    const summary = summaries.data?.[role.id];

                    return (
                      <tr key={role.id}>
                        <td>{String(role.name)}</td>
                        <td>
                          <div className={styles.badges}>
                            {sections.map((section) => {
                              const codes = [
                                ...new Set(section.groups.flatMap((group) => group.codes)),
                              ];
                              const count = codes.filter((code) =>
                                summary?.codes.includes(code),
                              ).length;
                              const Icon = section.icon;

                              return count > 0 ? (
                                <span className={styles.badge} key={section.title}>
                                  <Icon size={12} /> {section.title} {count}/{codes.length}
                                </span>
                              ) : null;
                            })}
                            {!summary && !summaries.isError ? 'Đang tải...' : null}
                          </div>
                        </td>
                        <td>
                          <span className={styles.usage}>
                            <Users size={15} /> {summary?.users ?? '—'} tài khoản
                          </span>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              aria-label={`Sửa vai trò ${String(role.name)}`}
                              disabled={loadingRoleId === role.id}
                              onClick={() => openEdit(role.id)}
                              type="button"
                            >
                              <Pencil size={17} />
                            </button>
                            <button
                              aria-label={`Xóa vai trò ${String(role.name)}`}
                              className={styles.deleteButton}
                              disabled={remove.isPending || (summary?.users ?? 0) > 0}
                              onClick={() => confirmDelete(role.id, String(role.name))}
                              type="button"
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>
      <Modal
        className={styles.dialog}
        description={
          editingRoleId
            ? 'Thay đổi quyền sẽ áp dụng ngay ở request tiếp theo của những người đang giữ vai trò này - không cần họ đăng nhập lại.'
            : 'Đặt tên vai trò và chọn những gì người giữ nó được làm. Sau đó gán vai trò cho nhân viên ở màn hình danh sách nhân viên.'
        }
        onClose={closeModal}
        open={open}
        title={editingRoleId ? 'Sửa vai trò' : 'Thêm vai trò'}
      >
        <div className={styles.formRow}>
          <label>
            Tên vai trò <em>*</em>
            <input
              autoFocus
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              placeholder="VD: Thu ngân"
              value={name}
            />
          </label>
          <label>
            Mô tả
            <input
              maxLength={2000}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="VD: Đứng quầy, tạo đơn và thu tiền tại chi nhánh"
              value={description}
            />
          </label>
        </div>
        <p className={styles.permissionIntro}>
          <strong>
            Quyền <em>*</em>
          </strong>{' '}
          - chọn nhóm bên trái, tích những việc vai trò này được làm. Mọi nhân viên luôn xem được
          sản phẩm, lịch và ca của mình; người phụ trách đơn làm được các bước của đơn mình, trừ
          "Bắt đầu vận chuyển".
        </p>
        <div className={styles.permissionLayout}>
          <aside className={styles.sectionList} aria-label="Nhóm quyền">
            <div className={styles.sectionButtons}>
              {sections.map((section, index) => {
                const Icon = section.icon;
                const codes = [...new Set(section.groups.flatMap((group) => group.codes))].filter(
                  (code) => available.has(code),
                );

                return (
                  <button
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
                        codes.some((code) => selected.includes(code)) ? styles.hasSelection : ''
                      }
                    >
                      {codes.filter((code) => selected.includes(code)).length}/{codes.length}
                    </b>
                  </button>
                );
              })}
            </div>
            <div className={styles.sectionSummary}>
              <p>
                Đã bật{' '}
                <strong>
                  {selectedCount} / {total}
                </strong>{' '}
                ô quyền
              </p>
              <button
                disabled={selected.length === 0}
                onClick={() => setSelected([])}
                type="button"
              >
                Bỏ chọn hết
              </button>
              <small>
                Vai trò nào cũng có sẵn: xem tồn kho, xem ngày lễ, xem lịch làm, xem phản ánh, gửi
                phản ánh cho hỗ trợ.
              </small>
            </div>
          </aside>
          <div className={styles.permissionPanel}>
            <div className={styles.panelHeading}>
              <div>
                {(() => {
                  const Icon = activeSection.icon;

                  return <Icon size={19} />;
                })()}
                <strong>{activeSection.title}</strong>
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
                <label className={styles.selectAll}>
                  <input
                    checked={
                      activeCodes.length > 0 && activeCodes.every((code) => selected.includes(code))
                    }
                    disabled={activeCodes.length === 0}
                    onChange={() => toggleCodes(activeCodes)}
                    type="checkbox"
                  />{' '}
                  Chọn cả nhóm
                </label>
              </div>
            </div>
            <p className={styles.panelDescription}>{activeSection.description}</p>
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
            <div className={styles.groupGrid}>
              {activeSection.groups.map((group) => {
                const codes = group.codes.filter((code) => available.has(code));
                const visibleCodes = codes.filter((code) =>
                  `${activeSection.title === 'Khác' && code === 'users.write' ? 'Tạo nhân viên' : (labels[code] ?? available.get(code)!.name)} ${available.get(code)!.description ?? ''}`
                    .toLocaleLowerCase('vi')
                    .includes(search.toLocaleLowerCase('vi')),
                );

                if (search && visibleCodes.length === 0) {
                  return null;
                }

                return (
                  <div className={styles.group} key={group.title}>
                    <label className={styles.groupHeader}>
                      <input
                        checked={codes.length > 0 && codes.every((code) => selected.includes(code))}
                        disabled={!codes.some((code) => grantable.has(code))}
                        onChange={() => toggleCodes(codes)}
                        type="checkbox"
                      />
                      <strong>{group.title}</strong>
                      <span>
                        {codes.filter((code) => selected.includes(code)).length}/{codes.length}
                      </span>
                    </label>
                    <div className={styles.groupItems}>
                      {visibleCodes.map((code) => {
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
                              {activeSection.title === 'Khác' && code === 'users.write'
                                ? 'Tạo nhân viên'
                                : (labels[code] ?? permission.name)}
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
                );
              })}
            </div>
          </div>
        </div>
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        ) : null}
        <div className={styles.footer}>
          <button className="btn" onClick={closeModal} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!name.trim() || selected.length === 0 || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            {editingRoleId ? <Pencil size={16} /> : <Plus size={16} />}
            {editingRoleId ? 'Lưu thay đổi' : 'Tạo vai trò'}
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
