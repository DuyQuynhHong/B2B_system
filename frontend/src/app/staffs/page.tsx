'use client';

import { notify, useActionConfirmation } from '@/components/ui/action-feedback';

import {
  ChevronDown,
  KeyRound,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCog,
  UsersRound,
  Warehouse,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState } from 'react';

import { SearchFilter } from '@/components/ui/search-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { ApiError } from '@/lib/api/api-error';
import type { ManagedLocation } from '@/lib/api/types';
import {
  createResource,
  listResource,
  postResourceAction,
  type RetailRecord,
  updateResource,
  updateResourceAction,
} from '@/features/workspace/retail.api';

import { LocationManagerDialog } from './location-manager-dialog';

const STATUS_OPTIONS = ['Tất cả trạng thái', 'Đang làm việc', 'Ngừng làm việc', 'Tạm khóa'];
const STATUS_QUERY_VALUES: Record<string, 'ACTIVE' | 'INACTIVE' | 'LOCKED' | undefined> = {
  'Đang làm việc': 'ACTIVE',
  'Ngừng làm việc': 'INACTIVE',
  'Tạm khóa': 'LOCKED',
};

interface StaffForm {
  username: string;
  password: string;
  phoneNumber: string;
  email: string;
  roleId: string;
  branchId: string;
  warehouseId: string;
  firstName: string;
  lastName: string;
  hireDate: string;
  dob: string;
  address: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
}

const EMPTY_STAFF_FORM: StaffForm = {
  username: '',
  password: '',
  phoneNumber: '',
  email: '',
  roleId: '',
  branchId: '',
  warehouseId: '',
  firstName: '',
  lastName: '',
  hireDate: '',
  dob: '',
  address: '',
  gender: 'MALE',
};

function recordLabel(record: RetailRecord) {
  return String(record.name ?? record.code ?? '');
}

function statusLabel(status: unknown) {
  return (
    (
      {
        ACTIVE: 'Đang làm việc',
        INACTIVE: 'Ngừng làm việc',
        LOCKED: 'Tạm khóa',
      } as Record<string, string>
    )[String(status)] ?? String(status ?? '')
  );
}

function staffRole(staff: RetailRecord, roles: RetailRecord[]) {
  return String(roles.find((role) => role.id === staff.roleId)?.name ?? '—');
}

function isLocationManagerRole(role: RetailRecord) {
  return role.code === 'BRANCH_MANAGER' || role.code === 'WAREHOUSE_MANAGER';
}

function staffBranch(staff: RetailRecord, branches: RetailRecord[]) {
  return String(
    branches.find((branch) => branch.id === staff.branchId)?.name ??
      (staff.warehouseId ? '—' : 'Toàn chuỗi'),
  );
}

function staffWarehouse(staff: RetailRecord, warehouses: RetailRecord[]) {
  return String(warehouses.find((warehouse) => warehouse.id === staff.warehouseId)?.name ?? '—');
}

function profileValue(staff: RetailRecord, key: string) {
  const profile = staff.profile;

  return profile && typeof profile === 'object'
    ? (profile as Record<string, unknown>)[key]
    : undefined;
}

function dateInputValue(value: unknown) {
  return value ? String(value).slice(0, 10) : '';
}

function formatDate(value: unknown) {
  if (!value) {
    return '—';
  }

  return new Date(String(value)).toLocaleDateString('vi-VN');
}

function genderLabel(value: unknown) {
  return (
    ({ MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as Record<string, string>)[String(value)] ?? '—'
  );
}

export default function StaffsPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const [managerDialog, setManagerDialog] = useState<ManagedLocation['kind']>();
  const canAssignManager = (kind: ManagedLocation['kind']) =>
    user &&
    !user.branchId &&
    !user.managedLocation &&
    user.permissions.includes('users.role') &&
    user.permissions.includes(`${kind}.write`);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<RetailRecord | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [form, setForm] = useState<StaffForm>(EMPTY_STAFF_FORM);
  const roles = useQuery({
    queryKey: ['roles', { limit: 100 }],
    queryFn: () => listResource('roles', { limit: 100 }),
  });
  const assignableRoles = (roles.data?.data ?? []).filter((role) => !isLocationManagerRole(role));
  const selectedStaffManagesLocation = Boolean(
    selectedStaff?.managedBranchId || selectedStaff?.managedWarehouseId,
  );
  const branches = useQuery({
    queryKey: ['branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const warehouses = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => listResource('warehouses', { limit: 100 }),
  });

  const selectedFilterRole = roles.data?.data.find(
    (role) => recordLabel(role) === filterValues.role,
  );
  const selectedBranch = branches.data?.data.find(
    (branch) => recordLabel(branch) === filterValues.branch,
  );
  const selectedWarehouse = warehouses.data?.data.find(
    (warehouse) => recordLabel(warehouse) === filterValues.warehouse,
  );
  const selectedStatus = STATUS_QUERY_VALUES[filterValues.status ?? ''];
  const selectedBranchId = String(selectedBranch?.id ?? selectedWarehouse?.branchId ?? '');
  const roleOptions = ['Tất cả vai trò', ...(roles.data?.data ?? []).map(recordLabel)];
  const branchOptions = ['Tất cả chi nhánh', ...(branches.data?.data ?? []).map(recordLabel)];
  const warehouseOptions = ['Tất cả kho', ...(warehouses.data?.data ?? []).map(recordLabel)];
  const formWarehouses = (warehouses.data?.data ?? []).filter(
    (warehouse) => !warehouse.branchId || !form.branchId || warehouse.branchId === form.branchId,
  );
  const filterGroups = [
    { key: 'status', label: 'Tất cả trạng thái', options: STATUS_OPTIONS },
    { key: 'role', label: 'Tất cả vai trò', options: roleOptions },
    { key: 'branch', label: 'Tất cả chi nhánh', options: branchOptions },
    { key: 'warehouse', label: 'Tất cả kho', options: warehouseOptions },
  ];
  const users = useQuery({
    queryKey: [
      'users',
      search,
      page,
      pageSize,
      selectedFilterRole?.id,
      selectedBranchId,
      selectedWarehouse?.id,
      selectedStatus,
    ],
    queryFn: () =>
      listResource('users', {
        keyword: search,
        limit: pageSize,
        page,
        roleId: selectedFilterRole?.id,
        branchId: selectedBranchId || undefined,
        warehouseId: selectedWarehouse?.id,
        status: selectedStatus,
      }),
  });
  const create = useMutation({
    meta: { successMessage: 'Đã thêm nhân viên.' },
    mutationFn: () =>
      createResource('users', {
        username: form.username.trim(),
        password: form.password,
        phoneNumber: form.phoneNumber.trim(),
        email: form.email.trim(),
        roleId: form.roleId,
        branchId: form.branchId || null,
        warehouseId: form.warehouseId || null,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        hireDate: form.hireDate,
        profile: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          dob: form.dob,
          address: form.address.trim(),
          gender: form.gender,
        },
      }),
    onSuccess: async () => {
      setModalOpen(false);
      setForm(EMPTY_STAFF_FORM);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['users'] }),
        client.invalidateQueries({ queryKey: ['roles', 'all', 'summary'] }),
      ]);
    },
  });

  const edit = useMutation({
    meta: { successMessage: 'Đã cập nhật nhân viên.' },
    mutationFn: () =>
      updateResource('users', selectedStaff!.id, {
        username: form.username.trim(),
        phoneNumber: form.phoneNumber.trim(),
        email: form.email.trim(),
        warehouseId: form.warehouseId || null,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        hireDate: form.hireDate,
        profile: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          dob: form.dob,
          address: form.address.trim(),
          gender: form.gender,
        },
      }),
    onSuccess: async () => {
      setEditOpen(false);
      setSelectedStaff(null);
      await client.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const confirmAction = useActionConfirmation();
  const updateStatus = useMutation({
    mutationFn: (status: 'ACTIVE' | 'INACTIVE' | 'LOCKED') =>
      updateResourceAction(`/users/${selectedStaff!.id}/status`, { status }),
    onSuccess: async (_, status) => {
      notify(
        status === 'INACTIVE'
          ? 'Đã ngừng hoạt động nhân viên.'
          : 'Đã cập nhật trạng thái nhân viên.',
      );
      await client.invalidateQueries({ queryKey: ['users'] });
      setSelectedStaff((current) => (current ? { ...current, status } : current));
      setLockConfirmOpen(false);
    },
  });

  const changeRole = useMutation({
    meta: { successMessage: 'Đã cập nhật vai trò nhân viên.' },
    mutationFn: (roleId: string) =>
      updateResourceAction(`/users/${selectedStaff!.id}/role`, {
        roleId,
        branchId: selectedStaff?.branchId ?? null,
      }),
    onSuccess: async (_, roleId) => {
      setSelectedStaff((current) => (current ? { ...current, roleId } : current));
      await Promise.all([
        client.invalidateQueries({ queryKey: ['users'] }),
        client.invalidateQueries({ queryKey: ['roles', 'all', 'summary'] }),
      ]);
    },
  });

  const changeBranch = useMutation({
    meta: { successMessage: 'Đã cập nhật chi nhánh của nhân viên.' },
    mutationFn: (branchId: string) =>
      updateResourceAction(`/users/${selectedStaff!.id}/branch`, {
        branchId: branchId || null,
      }),
    onSuccess: async (_, branchId) => {
      setSelectedStaff((current) =>
        current ? { ...current, branchId: branchId || null } : current,
      );
      await client.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const resetPassword = useMutation({
    meta: { successMessage: 'Đã đặt lại mật khẩu nhân viên.' },
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      postResourceAction(`/users/${id}/reset-password`, { newPassword: password }),
    onSuccess: () => {
      setNewPassword('');
      setConfirmPassword('');
      setResetPasswordOpen(false);
    },
  });

  const staffs = users.data?.data ?? [];
  const selectedRole = roles.data?.data.find((role) => role.id === form.roleId);
  const needsBranch = selectedRole?.code === 'SALES' || selectedRole?.code === 'ACCOUNTANT';
  const needsLocation = selectedRole?.code === 'WAREHOUSE';

  const openStaffEditor = (staff: RetailRecord) => {
    setForm({
      username: String(staff.username ?? ''),
      password: '',
      firstName: String(staff.firstName ?? profileValue(staff, 'firstName') ?? ''),
      lastName: String(staff.lastName ?? profileValue(staff, 'lastName') ?? ''),
      email: String(staff.email ?? ''),
      phoneNumber: String(staff.phoneNumber ?? staff.phone ?? ''),
      roleId: String(staff.roleId ?? ''),
      branchId: String(staff.branchId ?? ''),
      warehouseId: String(staff.warehouseId ?? ''),
      hireDate: dateInputValue(staff.hireDate ?? staff.createdAt),
      dob: dateInputValue(profileValue(staff, 'dob')),
      address: String(profileValue(staff, 'address') ?? ''),
      gender: ['MALE', 'FEMALE', 'OTHER'].includes(String(profileValue(staff, 'gender')))
        ? (profileValue(staff, 'gender') as StaffForm['gender'])
        : 'MALE',
    });
    setEditOpen(true);
  };

  const renderStaffDetail = (staff: RetailRecord) => (
    <div className="staff-detail staff-inline-detail">
      <div className="staff-detail-badges">
        <span className={`staff-status staff-status-${String(staff.status).toLowerCase()}`}>
          {statusLabel(staff.status)}
        </span>
        <span className="staff-detail-badge">{staffRole(staff, roles.data?.data ?? [])}</span>
      </div>
      <div className="staff-detail-grid">
        <div>
          <span>Họ và tên</span>
          <strong>{String(staff.fullName ?? '—')}</strong>
        </div>
        <div>
          <span>Tên đăng nhập</span>
          <strong>{String(staff.username ?? '—')}</strong>
        </div>
        <div>
          <span>Số điện thoại</span>
          <strong>{String(staff.phoneNumber ?? staff.phone ?? '—')}</strong>
        </div>
        <div>
          <span>Email</span>
          <strong>{String(staff.email ?? '—')}</strong>
        </div>
        <div>
          <span>Chi nhánh</span>
          <strong>{staffBranch(staff, branches.data?.data ?? [])}</strong>
        </div>
        <div>
          <span>Ngày vào làm</span>
          <strong>{formatDate(staff.hireDate ?? staff.createdAt)}</strong>
        </div>
        <div>
          <span>Kho</span>
          <strong>{staffWarehouse(staff, warehouses.data?.data ?? [])}</strong>
        </div>
        <div>
          <span>Ngày sinh</span>
          <strong>{formatDate(profileValue(staff, 'dob'))}</strong>
        </div>
        <div>
          <span>Giới tính</span>
          <strong>{genderLabel(profileValue(staff, 'gender'))}</strong>
        </div>
        <div>
          <span>Địa chỉ</span>
          <strong>{String(profileValue(staff, 'address') ?? '—')}</strong>
        </div>
        <div>
          <span>Cập nhật lần cuối</span>
          <strong>{formatDate(staff.updatedAt)}</strong>
        </div>
        <div>
          <span>Mã nhân viên</span>
          <strong>{String(staff.id)}</strong>
        </div>
      </div>
      <div className="staff-detail-actions">
        {staff.status !== 'INACTIVE' ? (
          <button
            className="btn btn-danger"
            disabled={updateStatus.isPending}
            onClick={() =>
              confirmAction({
                title: 'Ngừng hoạt động nhân viên?',
                description:
                  'Tài khoản của “' +
                  String(staff.fullName ?? staff.name ?? staff.id) +
                  '” sẽ được chuyển sang trạng thái ngừng hoạt động.',
                confirmLabel: 'Ngừng hoạt động',
                onConfirm: () => updateStatus.mutateAsync('INACTIVE'),
              })
            }
            type="button"
          >
            <Trash2 />
            Ngừng hoạt động
          </button>
        ) : null}
        <div className="staff-detail-actions-main">
          <button className="btn" onClick={() => openStaffEditor(staff)} type="button">
            <UserCog />
            Thay quản lý chi nhánh
          </button>
          {staff.status === 'LOCKED' ? (
            <button
              className="btn btn-primary"
              disabled={updateStatus.isPending}
              onClick={() => updateStatus.mutate('ACTIVE')}
              type="button"
            >
              Kích hoạt tài khoản
            </button>
          ) : (
            <>
              <button
                className="btn"
                disabled={updateStatus.isPending}
                onClick={() => setLockConfirmOpen(true)}
                type="button"
              >
                <LockKeyhole />
                Khóa tài khoản
              </button>
              <button
                className="btn"
                disabled={resetPassword.isPending}
                onClick={() => {
                  setNewPassword('');
                  setConfirmPassword('');
                  setResetPasswordOpen(true);
                }}
                type="button"
              >
                <KeyRound />
                Đổi mật khẩu
              </button>
            </>
          )}
          <button className="btn btn-primary" onClick={() => openStaffEditor(staff)} type="button">
            <Pencil />
            Chỉnh sửa
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhân viên">
      <div className="ikiot-inner-page staffs-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          Nhân viên
          <span>›</span>
          Danh sách
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Nhân viên</h1>
            <p>Quản lý danh sách nhân viên và phân quyền truy cập</p>
          </div>
          <div className="ikiot-heading-actions">
            {canAssignManager('branches') ? (
              <button className="btn" onClick={() => setManagerDialog('branches')} type="button">
                <UserCog />
                Đổi quản lý chi nhánh
              </button>
            ) : null}
            {canAssignManager('warehouses') ? (
              <button className="btn" onClick={() => setManagerDialog('warehouses')} type="button">
                <Warehouse />
                Đổi quản lý kho
              </button>
            ) : null}
            <button className="btn btn-primary" onClick={() => setModalOpen(true)} type="button">
              <Plus />
              Thêm nhân viên
            </button>
            <button
              aria-label="Làm mới danh sách nhân viên"
              className="btn"
              onClick={() => void users.refetch()}
              type="button"
            >
              <RefreshCw />
              Làm mới
            </button>
          </div>
        </div>

        {managerDialog ? (
          <LocationManagerDialog kind={managerDialog} onClose={() => setManagerDialog(undefined)} />
        ) : null}
        <div className="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search />
            <input
              aria-label="Tìm nhân viên"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên, số điện thoại, email..."
              value={search}
            />
          </label>
          {filterGroups.map((filter) => (
            <SearchFilter
              ariaLabel={filter.label}
              key={filter.key}
              onChange={(value) => {
                setFilterValues((current) => ({ ...current, [filter.key]: value }));
                setPage(1);
              }}
              options={[...filter.options]}
              triggerClassName="ikiot-filter staffs-filter"
              value={filterValues[filter.key] ?? filter.label}
            />
          ))}
        </div>

        <section aria-label="Danh sách nhân viên" className="ikiot-report-card staffs-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table staffs-employee-table">
              <thead>
                <tr>
                  <th>Nhân viên</th>
                  <th>Số điện thoại</th>
                  <th>Vai trò</th>
                  <th>Địa điểm làm việc</th>
                  <th>Ngày vào làm</th>
                  <th>Trạng thái</th>
                  <th aria-label="Mở chi tiết" />
                </tr>
              </thead>
              <tbody>
                {staffs.length > 0 ? (
                  staffs.map((staff) => {
                    const expanded = selectedStaff?.id === staff.id;

                    return (
                      <Fragment key={staff.id}>
                        <tr
                          aria-expanded={expanded}
                          className={`staff-row-clickable${expanded ? ' is-expanded' : ''}`}
                          onClick={() => setSelectedStaff(expanded ? null : staff)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setSelectedStaff(expanded ? null : staff);
                            }
                          }}
                          tabIndex={0}
                        >
                          <td>
                            <div className="staff-name-cell">
                              <strong>{String(staff.fullName ?? '')}</strong>
                            </div>
                          </td>
                          <td>{String(staff.phoneNumber ?? staff.phone ?? '—')}</td>
                          <td>{String(staffRole(staff, roles.data?.data ?? []))}</td>
                          <td className="staff-location-cell">
                            <div className="staff-work-locations">
                              {staff.branchId ? (
                                <span>
                                  <small>Chi nhánh</small>
                                  {staffBranch(staff, branches.data?.data ?? [])}
                                </span>
                              ) : null}
                              {staff.warehouseId ? (
                                <span>
                                  <small>Kho</small>
                                  {staffWarehouse(staff, warehouses.data?.data ?? [])}
                                </span>
                              ) : null}
                              {!staff.branchId && !staff.warehouseId ? 'Toàn chuỗi' : null}
                            </div>
                          </td>
                          <td>{formatDate(staff.hireDate ?? staff.createdAt)}</td>
                          <td>{statusLabel(staff.status)}</td>
                          <td className="staff-row-chevron">
                            <ChevronDown aria-hidden="true" />
                          </td>
                        </tr>
                        {expanded ? (
                          <tr className="staff-detail-row">
                            <td colSpan={7}>{renderStaffDetail(staff)}</td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7}>
                      <div className="ikiot-empty-state staffs-empty-state">
                        <UsersRound />
                        <strong>Chưa có nhân viên nào</strong>
                        <span>Chưa có nhân viên nào phù hợp với bộ lọc hiện tại</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <PaginationFooter
          isLoading={users.isFetching}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          total={users.data?.meta?.total ?? 0}
          totalLabel="nhân viên"
          totalPages={users.data?.meta?.totalPages ?? 1}
        />
      </div>

      <Modal
        onClose={() => {
          if (!updateStatus.isPending) {
            setLockConfirmOpen(false);
          }
        }}
        open={lockConfirmOpen}
        title="Khóa tài khoản"
      >
        <p className="text-sm text-muted">
          Bạn có chắc muốn khóa tài khoản của {String(selectedStaff?.fullName ?? 'nhân viên này')}?
          Tài khoản sẽ không thể đăng nhập cho đến khi được kích hoạt lại.
        </p>
        <div className="modal-footer">
          <button
            className="btn"
            disabled={updateStatus.isPending}
            onClick={() => setLockConfirmOpen(false)}
            type="button"
          >
            Hủy
          </button>
          <button
            className="btn btn-danger"
            disabled={updateStatus.isPending || !selectedStaff}
            onClick={() => {
              if (selectedStaff) {
                updateStatus.mutate('LOCKED');
              }
            }}
            type="button"
          >
            {updateStatus.isPending ? 'Đang khóa...' : 'Khóa tài khoản'}
          </button>
        </div>
      </Modal>

      <Modal
        onClose={() => {
          if (!resetPassword.isPending) {
            setResetPasswordOpen(false);
          }
        }}
        open={resetPasswordOpen}
        title="Đổi mật khẩu"
      >
        <div className="form-grid">
          <label className="field">
            <span>Mật khẩu mới</span>
            <input
              autoFocus
              className="input"
              disabled={resetPassword.isPending}
              onChange={(event) => setNewPassword(event.target.value)}
              type="password"
              value={newPassword}
            />
          </label>
          <label className="field">
            <span>Xác nhận mật khẩu</span>
            <input
              className="input"
              disabled={resetPassword.isPending}
              onChange={(event) => setConfirmPassword(event.target.value)}
              type="password"
              value={confirmPassword}
            />
          </label>
        </div>
        {newPassword && newPassword.length < 12 ? (
          <p className="field-error">Mật khẩu mới phải có ít nhất 12 ký tự.</p>
        ) : null}
        {confirmPassword && newPassword !== confirmPassword ? (
          <p className="field-error">Mật khẩu xác nhận không khớp.</p>
        ) : null}
        {resetPassword.isError ? (
          <p className="field-error" role="alert">
            {resetPassword.error instanceof ApiError
              ? resetPassword.error.message
              : 'Không thể đổi mật khẩu. Vui lòng thử lại.'}
          </p>
        ) : null}
        <div className="modal-footer">
          <button
            className="btn"
            disabled={resetPassword.isPending}
            onClick={() => setResetPasswordOpen(false)}
            type="button"
          >
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              newPassword.length < 12 || newPassword !== confirmPassword || resetPassword.isPending
            }
            onClick={() => {
              if (selectedStaff) {
                resetPassword.mutate({ id: selectedStaff.id, password: newPassword });
              }
            }}
            type="button"
          >
            <KeyRound />
            {resetPassword.isPending ? 'Đang lưu...' : 'Lưu mật khẩu'}
          </button>
        </div>
      </Modal>

      <Modal
        className="sm:max-w-3xl"
        onClose={() => setModalOpen(false)}
        open={modalOpen}
        title="Thêm nhân viên"
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor="staff-last-name">Họ</label>
            <input
              className="input"
              id="staff-last-name"
              onChange={(event) => setForm({ ...form, lastName: event.target.value })}
              value={form.lastName}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-first-name">Tên</label>
            <input
              className="input"
              id="staff-first-name"
              onChange={(event) => setForm({ ...form, firstName: event.target.value })}
              value={form.firstName}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-phone">Số điện thoại</label>
            <input
              className="input"
              id="staff-phone"
              onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })}
              value={form.phoneNumber}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-email">Email</label>
            <input
              className="input"
              id="staff-email"
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              type="email"
              value={form.email}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-username">Tên đăng nhập</label>
            <input
              className="input"
              id="staff-username"
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              value={form.username}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-password">Mật khẩu (ít nhất 12 ký tự)</label>
            <input
              className="input"
              id="staff-password"
              minLength={12}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              type="password"
              value={form.password}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-role">Vai trò</label>
            <select
              className="input"
              id="staff-role"
              onChange={(event) => {
                const roleId = event.target.value;
                const role = roles.data?.data.find((item) => item.id === roleId);

                setForm({
                  ...form,
                  roleId,
                  branchId: role?.code === 'MANAGER' ? '' : form.branchId,
                  warehouseId: role?.code === 'MANAGER' ? '' : form.warehouseId,
                });
              }}
              value={form.roleId}
            >
              <option value="">Chọn vai trò</option>
              {assignableRoles.map((role) => (
                <option key={role.id} value={role.id}>
                  {String(role.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="staff-branch">Chi nhánh</label>
            <select
              className="input"
              id="staff-branch"
              onChange={(event) => setForm({ ...form, branchId: event.target.value })}
              value={form.branchId}
            >
              <option value="">Toàn chuỗi</option>
              {branches.data?.data.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {String(branch.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="staff-warehouse">Kho</label>
            <select
              className="input"
              id="staff-warehouse"
              onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
              value={form.warehouseId}
            >
              <option value="">Chưa phân kho</option>
              {formWarehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {String(warehouse.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="staff-hire-date">Ngày vào làm</label>
            <input
              className="input"
              id="staff-hire-date"
              onChange={(event) => setForm({ ...form, hireDate: event.target.value })}
              type="date"
              value={form.hireDate}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-dob">Ngày sinh</label>
            <input
              className="input"
              id="staff-dob"
              onChange={(event) => setForm({ ...form, dob: event.target.value })}
              type="date"
              value={form.dob}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-gender">Giới tính</label>
            <select
              className="input"
              id="staff-gender"
              onChange={(event) =>
                setForm({ ...form, gender: event.target.value as StaffForm['gender'] })
              }
              value={form.gender}
            >
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
          <div className="field form-grid-full">
            <label htmlFor="staff-address">Địa chỉ</label>
            <input
              className="input"
              id="staff-address"
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              value={form.address}
            />
          </div>
        </div>
        {users.isError ? (
          <p className="field-error" role="alert">
            {users.error.message}
          </p>
        ) : null}
        {create.isError ? (
          <div className="field-error" role="alert">
            <p>{create.error.message}</p>
            {create.error instanceof ApiError && create.error.details.length > 0 ? (
              <ul>
                {create.error.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setModalOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.username.trim() ||
              form.password.length < 12 ||
              !form.firstName.trim() ||
              !form.lastName.trim() ||
              !form.phoneNumber.trim() ||
              !form.email.trim() ||
              !form.roleId ||
              (needsBranch && !form.branchId) ||
              (needsLocation && !form.branchId && !form.warehouseId) ||
              !form.hireDate ||
              !form.dob ||
              !form.address.trim() ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu nhân viên
          </button>
        </div>
      </Modal>

      <Modal
        description="Thông tin nhân viên và các thao tác quản lý tài khoản."
        onClose={() => setSelectedStaff(null)}
        open={false}
        title={selectedStaff?.fullName ? String(selectedStaff.fullName) : 'Chi tiết nhân viên'}
      >
        {selectedStaff ? (
          <div className="staff-detail">
            <div className="staff-detail-badges">
              <span
                className={`staff-status staff-status-${String(selectedStaff.status).toLowerCase()}`}
              >
                {statusLabel(selectedStaff.status)}
              </span>
              <span className="staff-detail-badge">
                {staffRole(selectedStaff, roles.data?.data ?? [])}
              </span>
            </div>
            <div className="staff-detail-grid">
              <div>
                <span>Họ và tên</span>
                <strong>{String(selectedStaff.fullName ?? '—')}</strong>
              </div>
              <div>
                <span>Tên đăng nhập</span>
                <strong>{String(selectedStaff.username ?? '—')}</strong>
              </div>
              <div>
                <span>Số điện thoại</span>
                <strong>{String(selectedStaff.phoneNumber ?? selectedStaff.phone ?? '—')}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{String(selectedStaff.email ?? '—')}</strong>
              </div>
              <div>
                <span>Chi nhánh</span>
                <strong>{staffBranch(selectedStaff, branches.data?.data ?? [])}</strong>
              </div>
              <div>
                <span>Ngày vào làm</span>
                <strong>{formatDate(selectedStaff.hireDate ?? selectedStaff.createdAt)}</strong>
              </div>
              <div>
                <span>Kho</span>
                <strong>{staffWarehouse(selectedStaff, warehouses.data?.data ?? [])}</strong>
              </div>
              <div>
                <span>Ngày sinh</span>
                <strong>{formatDate(profileValue(selectedStaff, 'dob'))}</strong>
              </div>
              <div>
                <span>Giới tính</span>
                <strong>{genderLabel(profileValue(selectedStaff, 'gender'))}</strong>
              </div>
              <div>
                <span>Địa chỉ</span>
                <strong>{String(profileValue(selectedStaff, 'address') ?? '—')}</strong>
              </div>
              <div>
                <span>Cập nhật lần cuối</span>
                <strong>{formatDate(selectedStaff.updatedAt)}</strong>
              </div>
              <div>
                <span>Mã nhân viên</span>
                <strong>{String(selectedStaff.id)}</strong>
              </div>
            </div>
            <div className="staff-detail-actions">
              <button
                className="btn"
                onClick={() => {
                  setForm({
                    username: String(selectedStaff.username ?? ''),
                    password: '',
                    firstName: String(
                      selectedStaff.firstName ?? profileValue(selectedStaff, 'firstName') ?? '',
                    ),
                    lastName: String(
                      selectedStaff.lastName ?? profileValue(selectedStaff, 'lastName') ?? '',
                    ),
                    email: String(selectedStaff.email ?? ''),
                    phoneNumber: String(selectedStaff.phoneNumber ?? selectedStaff.phone ?? ''),
                    roleId: String(selectedStaff.roleId ?? ''),
                    branchId: String(selectedStaff.branchId ?? ''),
                    warehouseId: String(selectedStaff.warehouseId ?? ''),
                    hireDate: dateInputValue(selectedStaff.hireDate ?? selectedStaff.createdAt),
                    dob: dateInputValue(profileValue(selectedStaff, 'dob')),
                    address: String(profileValue(selectedStaff, 'address') ?? ''),
                    gender: ['MALE', 'FEMALE', 'OTHER'].includes(
                      String(profileValue(selectedStaff, 'gender')),
                    )
                      ? (profileValue(selectedStaff, 'gender') as StaffForm['gender'])
                      : 'MALE',
                  });
                  setEditOpen(true);
                }}
                type="button"
              >
                Chỉnh sửa
              </button>
              {selectedStaff.status === 'LOCKED' ? (
                <button
                  className="btn btn-primary"
                  disabled={updateStatus.isPending}
                  onClick={() => updateStatus.mutate('ACTIVE')}
                  type="button"
                >
                  Kích hoạt tài khoản
                </button>
              ) : (
                <>
                  <button
                    className="btn"
                    disabled={updateStatus.isPending}
                    onClick={() =>
                      updateStatus.mutate(selectedStaff.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')
                    }
                    type="button"
                  >
                    {selectedStaff.status === 'ACTIVE' ? 'Ngừng làm việc' : 'Mở lại tài khoản'}
                  </button>
                  <button
                    className="btn"
                    disabled={updateStatus.isPending}
                    onClick={() => setLockConfirmOpen(true)}
                    type="button"
                  >
                    Khóa tài khoản
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      setNewPassword('');
                      setConfirmPassword('');
                      setResetPasswordOpen(true);
                    }}
                    type="button"
                  >
                    <KeyRound />
                    Đổi mật khẩu
                  </button>
                </>
              )}
              <label className="field">
                <span>Vai trò</span>
                <select
                  className="input"
                  disabled={selectedStaffManagesLocation || changeRole.isPending}
                  onChange={(event) => changeRole.mutate(event.target.value)}
                  title={
                    selectedStaffManagesLocation
                      ? 'Dùng chức năng đổi quản lý để bàn giao.'
                      : undefined
                  }
                  value={String(selectedStaff.roleId ?? '')}
                >
                  {(selectedStaffManagesLocation
                    ? roles.data?.data?.filter((role) => role.id === selectedStaff.roleId)
                    : assignableRoles
                  )?.map((role) => (
                    <option key={role.id} value={role.id}>
                      {String(role.name ?? '')}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Chi nhánh</span>
                <select
                  className="input"
                  onChange={(event) => changeBranch.mutate(event.target.value)}
                  value={String(selectedStaff.branchId ?? '')}
                >
                  <option value="">Toàn chuỗi</option>
                  {branches.data?.data.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {String(branch.name ?? '')}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        className="sm:max-w-3xl"
        onClose={() => setEditOpen(false)}
        open={editOpen}
        title="Chỉnh sửa nhân viên"
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor="edit-staff-last-name">Họ</label>
            <input
              className="input"
              id="edit-staff-last-name"
              onChange={(event) => setForm({ ...form, lastName: event.target.value })}
              value={form.lastName}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-first-name">Tên</label>
            <input
              className="input"
              id="edit-staff-first-name"
              onChange={(event) => setForm({ ...form, firstName: event.target.value })}
              value={form.firstName}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-username">Tên đăng nhập</label>
            <input
              className="input"
              id="edit-staff-username"
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              value={form.username}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-phone">Số điện thoại</label>
            <input
              className="input"
              id="edit-staff-phone"
              onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })}
              value={form.phoneNumber}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-email">Email</label>
            <input
              className="input"
              id="edit-staff-email"
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              type="email"
              value={form.email}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-warehouse">Kho</label>
            <select
              className="input"
              id="edit-staff-warehouse"
              onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
              value={form.warehouseId}
            >
              <option value="">Chưa phân kho</option>
              {formWarehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {String(warehouse.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="edit-staff-hire-date">Ngày vào làm</label>
            <input
              className="input"
              id="edit-staff-hire-date"
              onChange={(event) => setForm({ ...form, hireDate: event.target.value })}
              type="date"
              value={form.hireDate}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-dob">Ngày sinh</label>
            <input
              className="input"
              id="edit-staff-dob"
              onChange={(event) => setForm({ ...form, dob: event.target.value })}
              type="date"
              value={form.dob}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-staff-gender">Giới tính</label>
            <select
              className="input"
              id="edit-staff-gender"
              onChange={(event) =>
                setForm({ ...form, gender: event.target.value as StaffForm['gender'] })
              }
              value={form.gender}
            >
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
          <div className="field form-grid-full">
            <label htmlFor="edit-staff-address">Địa chỉ</label>
            <input
              className="input"
              id="edit-staff-address"
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              value={form.address}
            />
          </div>
        </div>
        {edit.isError ? <p className="field-error">{edit.error.message}</p> : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setEditOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.firstName.trim() ||
              !form.lastName.trim() ||
              !form.username.trim() ||
              !form.phoneNumber.trim() ||
              !form.email.trim() ||
              !form.hireDate ||
              !form.dob ||
              !form.address.trim() ||
              edit.isPending
            }
            onClick={() => edit.mutate()}
            type="button"
          >
            Lưu thay đổi
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
