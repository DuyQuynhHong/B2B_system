'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { RequiredMark } from '@/components/ui/required-mark';
import { DetailTableRow } from '@/components/ui/detail-table-row';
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
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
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
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

const STATUS_OPTIONS = ['Tất cả trạng thái', 'Đang làm việc', 'Ngừng làm việc', 'Tạm khóa'];
const STATUS_QUERY_VALUES: Record<string, 'ACTIVE' | 'INACTIVE' | 'LOCKED' | undefined> = {
  'Đang làm việc': 'ACTIVE',
  'Ngừng làm việc': 'INACTIVE',
  'Tạm khóa': 'LOCKED',
};

type StaffWorkplace = 'chain' | 'branch' | 'warehouse';

const WORKPLACE_LABELS: Record<StaffWorkplace, string> = {
  chain: 'Toàn chuỗi',
  branch: 'Chi nhánh',
  warehouse: 'Kho',
};

const STAFF_GENDER_OPTIONS = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
] as const;

interface StaffForm {
  username: string;
  password: string;
  phoneNumber: string;
  email: string;
  roleId: string;
  workplace: StaffWorkplace;
  branchId: string;
  warehouseId: string;
  firstName: string;
  lastName: string;
  hireDate: string;
  dob: string;
  address: string;
  gender: '' | 'MALE' | 'FEMALE' | 'OTHER';
}

const EMPTY_STAFF_FORM: StaffForm = {
  username: '',
  password: '',
  phoneNumber: '',
  email: '',
  roleId: '',
  workplace: 'branch',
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

function roleWorkplaces(role: RetailRecord | undefined): StaffWorkplace[] {
  switch (role?.code) {
    case 'MANAGER':
      return ['chain'];
    case 'SALES':
    case 'BRANCH_MANAGER':
      return ['branch'];
    case 'WAREHOUSE':
      return ['branch', 'warehouse'];
    case 'WAREHOUSE_MANAGER':
      return ['warehouse'];
    default:
      return ['branch', 'warehouse', 'chain'];
  }
}

function staffWorkplace(staff: RetailRecord, role: RetailRecord | undefined): StaffWorkplace {
  if (staff.managedWarehouseId) {
    return 'warehouse';
  }

  if (staff.managedBranchId) {
    return 'branch';
  }

  if (staff.warehouseId && (!staff.branchId || role?.code === 'WAREHOUSE')) {
    return 'warehouse';
  }

  return staff.branchId ? 'branch' : 'chain';
}

function StaffAssignmentFields({
  prefix,
  form,
  roles,
  branches,
  warehouses,
  fixedWorkplace,
  roleLocked = false,
  workplaceLocked = false,
  managesLocation = false,
  onChange,
}: {
  prefix: string;
  form: StaffForm;
  roles: RetailRecord[];
  branches: RetailRecord[];
  warehouses: RetailRecord[];
  fixedWorkplace?: StaffWorkplace;
  roleLocked?: boolean;
  workplaceLocked?: boolean;
  managesLocation?: boolean;
  onChange: (form: StaffForm) => void;
}) {
  const getWorkplaces = (role: RetailRecord | undefined) =>
    roleWorkplaces(role).filter((kind) => !fixedWorkplace || kind === fixedWorkplace);
  const workplaces = getWorkplaces(roles.find((role) => role.id === form.roleId));
  const locations = form.workplace === 'branch' ? branches : warehouses;
  const locationId = form.workplace === 'branch' ? form.branchId : form.warehouseId;
  const locationLabel = WORKPLACE_LABELS[form.workplace];
  const locationOptions = [
    { value: '', label: `Chọn ${locationLabel.toLocaleLowerCase('vi')}` },
    ...locations
      .filter((location) => location.id === locationId || location.status === 'ACTIVE')
      .map((location) => ({ value: location.id, label: recordLabel(location) })),
  ];

  function selectWorkplace(workplace: StaffWorkplace, roleId = form.roleId) {
    if (workplace === form.workplace) {
      onChange({ ...form, roleId });

      return;
    }

    onChange({ ...form, roleId, workplace, branchId: '', warehouseId: '' });
  }

  return (
    <>
      <div className="field">
        <label htmlFor={`${prefix}-role`}>
          Vai trò{' '}
          <span aria-hidden="true" className="text-error-text">
            *
          </span>
        </label>
        <SearchFilter
          disabled={roleLocked}
          onChange={(roleId) => {
            const options = getWorkplaces(roles.find((role) => role.id === roleId));

            selectWorkplace(
              options.includes(form.workplace) ? form.workplace : (options[0] ?? form.workplace),
              roleId,
            );
          }}
          options={[
            { value: '', label: 'Chọn vai trò' },
            ...roles.map((role) => {
              const options = getWorkplaces(role);

              return {
                value: role.id,
                label: recordLabel(role),
                disabled:
                  role.id !== form.roleId &&
                  (!options.length || (workplaceLocked && !options.includes(form.workplace))),
              };
            }),
          ]}
          required
          triggerClassName="ikiot-filter w-full"
          triggerId={`${prefix}-role`}
          value={form.roleId}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-workplace`}>
          Thuộc về{' '}
          <span aria-hidden="true" className="text-error-text">
            *
          </span>
        </label>
        <SearchFilter
          disabled={workplaceLocked || workplaces.length <= 1}
          onChange={(value) => selectWorkplace(value as StaffWorkplace)}
          options={[...new Set([...workplaces, form.workplace])].map((kind) => ({
            value: kind,
            label: WORKPLACE_LABELS[kind],
            disabled: !workplaces.includes(kind),
          }))}
          required
          triggerClassName="ikiot-filter w-full"
          triggerId={`${prefix}-workplace`}
          value={form.workplace}
        />
      </div>
      {form.workplace !== 'chain' ? (
        <div className="field">
          <label htmlFor={`${prefix}-location`}>
            {locationLabel}{' '}
            <span aria-hidden="true" className="text-error-text">
              *
            </span>
          </label>
          <SearchFilter
            disabled={workplaceLocked}
            onChange={(id) => {
              onChange({
                ...form,
                branchId: form.workplace === 'branch' ? id : '',
                warehouseId: form.workplace === 'warehouse' ? id : '',
              });
            }}
            options={locationOptions}
            required
            triggerClassName="ikiot-filter w-full"
            triggerId={`${prefix}-location`}
            value={locationId}
          />
        </div>
      ) : null}
      {managesLocation ? (
        <p className="form-grid-full text-sm text-muted">
          Dùng Đổi quản lý chi nhánh hoặc Đổi quản lý kho để bàn giao trước khi đổi vai trò hay nơi
          làm việc.
        </p>
      ) : null}
      <label className="field form-grid-full">
        <span>
          Ngày vào làm
          <RequiredMark />
        </span>
        <input
          className="input"
          id={`${prefix}-hire-date`}
          onChange={(event) => onChange({ ...form, hireDate: event.target.value })}
          type="date"
          value={form.hireDate}
        />
      </label>
    </>
  );
}

export default function StaffsPage() {
  const columns = useTableColumns({
    employee: 'Nhân viên',
    phone: 'Số điện thoại',
    role: 'Vai trò',
    location: 'Địa điểm làm việc',
    hiredAt: 'Ngày vào làm',
    status: 'Trạng thái',
  });
  const client = useQueryClient();
  const workspace = useWorkspaceLocation();
  const user = useAuthStore((state) => state.session?.user);
  const [managerDialog, setManagerDialog] = useState<{
    kind: ManagedLocation['kind'];
    locationId?: string;
  }>();
  const canAssignManager = (kind: ManagedLocation['kind']) =>
    user &&
    !user.branchId &&
    !user.managedLocation &&
    !user.workLocation &&
    user.permissions.includes('users.role') &&
    user.permissions.includes(`${kind}.write`);
  const canWriteStaff = user?.permissions.includes('users.write');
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
  const assignableRoles = (roles.data?.data ?? []).filter(
    (role) =>
      role.status === 'ACTIVE' &&
      !isLocationManagerRole(role) &&
      (role.code !== 'MANAGER' ||
        (user?.role.code === 'MANAGER' &&
          !user.branchId &&
          !user.workLocation &&
          !user.managedLocation)),
  );
  const selectedStaffManagesLocation = Boolean(
    selectedStaff?.managedBranchId || selectedStaff?.managedWarehouseId,
  );
  const canEditStaffRole =
    !selectedStaffManagesLocation && user?.permissions.includes('users.role');
  const canEditStaffWorkplace =
    !workspace && !selectedStaffManagesLocation && user?.permissions.includes('users.branch');
  const scopedWorkplace = user?.branchId
    ? 'branch'
    : user?.workLocation?.kind === 'warehouses' || user?.managedLocation?.kind === 'warehouses'
      ? 'warehouse'
      : undefined;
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
  const selectedStatus = STATUS_QUERY_VALUES[filterValues.status ?? ''];
  const workspaceBranch = workspace?.kind === 'branches' ? workspace : undefined;
  const workspaceWarehouse = workspace?.kind === 'warehouses' ? workspace : undefined;
  const createWorkplace = workspaceBranch
    ? 'branch'
    : workspaceWarehouse
      ? 'warehouse'
      : scopedWorkplace;
  const selectedBranchId = workspace ? workspaceBranch?.id : filterValues.branch;
  const selectedWarehouseId = workspace ? workspaceWarehouse?.id : filterValues.warehouse;
  const roleOptions = ['Tất cả vai trò', ...(roles.data?.data ?? []).map(recordLabel)];
  const branchOptions = [
    { value: '', label: 'Tất cả chi nhánh' },
    ...(branches.data?.data ?? []).map((branch) => ({
      value: branch.id,
      label: recordLabel(branch),
    })),
  ];
  const warehouseOptions = [
    { value: '', label: 'Tất cả kho' },
    ...(warehouses.data?.data ?? []).map((warehouse) => ({
      value: warehouse.id,
      label: recordLabel(warehouse),
    })),
  ];
  const formWarehouses = (warehouses.data?.data ?? []).filter(
    (warehouse) => !warehouse.branchId || warehouse.id === form.warehouseId,
  );
  const formAssignmentComplete =
    Boolean(form.roleId) &&
    (form.workplace === 'chain' ||
      (form.workplace === 'branch' ? Boolean(form.branchId) : Boolean(form.warehouseId)));
  const staffNamesChanged =
    selectedStaff &&
    (form.firstName.trim() !==
      String(selectedStaff.firstName ?? profileValue(selectedStaff, 'firstName') ?? '').trim() ||
      form.lastName.trim() !==
        String(selectedStaff.lastName ?? profileValue(selectedStaff, 'lastName') ?? '').trim());
  const canSubmitCreate = Boolean(
    form.username.trim() &&
    form.password.length >= 12 &&
    form.firstName.trim() &&
    form.lastName.trim() &&
    form.phoneNumber.trim() &&
    form.email.trim() &&
    formAssignmentComplete &&
    form.hireDate &&
    form.dob &&
    form.address.trim(),
  );
  const canSubmitEdit = Boolean(
    selectedStaff &&
    form.username.trim() &&
    formAssignmentComplete &&
    form.hireDate &&
    (!staffNamesChanged || (form.firstName.trim() && form.lastName.trim())),
  );
  const filterGroups = [
    {
      key: 'role',
      label: 'Tất cả vai trò',
      options: roleOptions,
      value: filterValues.role ?? 'Tất cả vai trò',
    },
    {
      key: 'status',
      label: 'Tất cả trạng thái',
      options: STATUS_OPTIONS,
      value: filterValues.status ?? 'Tất cả trạng thái',
    },
    {
      key: 'branch',
      label: 'Chi nhánh',
      options: branchOptions,
      value: selectedBranchId ?? '',
      triggerLabel: workspaceBranch?.name,
      disabled: Boolean(workspace),
    },
    {
      key: 'warehouse',
      label: 'Kho',
      options: warehouseOptions,
      value: selectedWarehouseId ?? '',
      triggerLabel: workspaceWarehouse?.name,
      disabled: Boolean(workspace),
    },
  ];
  const users = useQuery({
    queryKey: [
      'users',
      search,
      page,
      pageSize,
      selectedFilterRole?.id,
      selectedBranchId,
      selectedWarehouseId,
      selectedStatus,
    ],
    queryFn: () =>
      listResource('users', {
        keyword: search,
        limit: pageSize,
        page,
        roleId: selectedFilterRole?.id,
        branchId: selectedBranchId,
        warehouseId: selectedWarehouseId,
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
        ...(form.phoneNumber.trim() ? { phoneNumber: form.phoneNumber.trim() } : {}),
        ...(form.email.trim() ? { email: form.email.trim() } : {}),
        ...(canEditStaffRole ? { roleId: form.roleId } : {}),
        ...(canEditStaffWorkplace
          ? { branchId: form.branchId || null, warehouseId: form.warehouseId || null }
          : {}),
        ...(staffNamesChanged
          ? { firstName: form.firstName.trim(), lastName: form.lastName.trim() }
          : {}),
        hireDate: form.hireDate,
        profile: {
          dob: form.dob || null,
          address: form.address.trim() || null,
          ...(form.gender ? { gender: form.gender } : {}),
        },
      }),
    onSuccess: async () => {
      setEditOpen(false);
      setSelectedStaff(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['users'] }),
        client.invalidateQueries({ queryKey: ['roles', 'all', 'summary'] }),
        client.invalidateQueries({ queryKey: ['location-manager'] }),
      ]);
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
  const editRoleOptions = (roles.data?.data ?? []).filter(
    (role) => role.id === selectedStaff?.roleId || assignableRoles.includes(role),
  );

  const openStaffEditor = (staff: RetailRecord) => {
    const role = roles.data?.data.find((item) => item.id === staff.roleId);

    edit.reset();
    setSelectedStaff(staff);
    setForm({
      username: String(staff.username ?? ''),
      password: '',
      firstName: String(staff.firstName ?? profileValue(staff, 'firstName') ?? ''),
      lastName: String(staff.lastName ?? profileValue(staff, 'lastName') ?? ''),
      email: String(staff.email ?? ''),
      phoneNumber: String(staff.phoneNumber ?? staff.phone ?? ''),
      roleId: String(staff.roleId ?? ''),
      workplace: staffWorkplace(staff, role),
      branchId: String(staff.branchId ?? ''),
      warehouseId: String(staff.warehouseId ?? ''),
      hireDate: dateInputValue(staff.hireDate ?? staff.createdAt),
      dob: dateInputValue(profileValue(staff, 'dob')),
      address: String(profileValue(staff, 'address') ?? ''),
      gender: ['MALE', 'FEMALE', 'OTHER'].includes(String(profileValue(staff, 'gender')))
        ? (profileValue(staff, 'gender') as StaffForm['gender'])
        : '',
    });
    setEditOpen(true);
  };

  const renderStaffDetail = (staff: RetailRecord) => {
    const managerKind =
      staff.managedWarehouseId || (!staff.branchId && staff.warehouseId)
        ? 'warehouses'
        : 'branches';
    const managerLocationId = managerKind === 'warehouses' ? staff.warehouseId : staff.branchId;

    return (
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
            {managerLocationId && canAssignManager(managerKind) ? (
              <button
                className="btn"
                onClick={() =>
                  setManagerDialog({ kind: managerKind, locationId: String(managerLocationId) })
                }
                type="button"
              >
                <UserCog />
                {managerKind === 'warehouses' ? 'Đổi quản lý kho' : 'Đổi quản lý chi nhánh'}
              </button>
            ) : null}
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
            {canWriteStaff ? (
              <button
                className="btn btn-primary"
                onClick={() => openStaffEditor(staff)}
                type="button"
              >
                <Pencil />
                Chỉnh sửa
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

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
            <h1>
              <WorkspacePageTitle title="Nhân viên" />
            </h1>
            <p>Quản lý danh sách nhân viên và phân quyền truy cập</p>
          </div>
          <div className="ikiot-heading-actions">
            {canAssignManager('branches') ? (
              <button
                className="btn"
                onClick={() =>
                  setManagerDialog({ kind: 'branches', locationId: workspaceBranch?.id })
                }
                type="button"
              >
                <UserCog />
                Đổi quản lý chi nhánh
              </button>
            ) : null}
            {canAssignManager('warehouses') ? (
              <button
                className="btn"
                onClick={() =>
                  setManagerDialog({ kind: 'warehouses', locationId: workspaceWarehouse?.id })
                }
                type="button"
              >
                <Warehouse />
                Đổi quản lý kho
              </button>
            ) : null}
            {canWriteStaff ? (
              <button
                className="btn btn-primary"
                onClick={() => {
                  create.reset();
                  setForm({
                    ...EMPTY_STAFF_FORM,
                    workplace: createWorkplace ?? 'branch',
                    branchId: workspaceBranch?.id ?? user?.branchId ?? '',
                    warehouseId: workspaceWarehouse?.id ?? '',
                  });
                  setModalOpen(true);
                }}
                type="button"
              >
                <Plus />
                Thêm nhân viên
              </button>
            ) : null}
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
          <LocationManagerDialog
            initialLocationId={managerDialog.locationId}
            kind={managerDialog.kind}
            onClose={() => setManagerDialog(undefined)}
          />
        ) : null}
        <TableToolbar columns={columns} filtersClassName="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search />
            <input
              aria-label="Tìm nhân viên"
              autoComplete="off"
              name="staff-directory-query"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên, số điện thoại, email..."
              type="search"
              value={search}
            />
          </label>
          {filterGroups.map((filter) => (
            <SearchFilter
              ariaLabel={filter.label}
              disabled={filter.disabled}
              key={filter.key}
              onChange={(value) => {
                setFilterValues((current) => ({ ...current, [filter.key]: value }));
                setPage(1);
              }}
              options={filter.options}
              triggerClassName="ikiot-filter staffs-filter"
              triggerLabel={filter.triggerLabel}
              value={filter.value}
            />
          ))}
        </TableToolbar>

        <section aria-label="Danh sách nhân viên" className="ikiot-report-card staffs-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table staffs-employee-table">
              <thead>
                <tr>
                  <th {...columns.cell('employee')}>{columns.label('employee')}</th>
                  <th {...columns.cell('phone')}>{columns.label('phone')}</th>
                  <th {...columns.cell('role')}>{columns.label('role')}</th>
                  <th {...columns.cell('location')}>{columns.label('location')}</th>
                  <th {...columns.cell('hiredAt')}>{columns.label('hiredAt')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                  <th aria-label="Mở chi tiết" />
                </tr>
              </thead>
              <tbody>
                {staffs.length > 0 ? (
                  staffs.map((staff) => {
                    const expanded = selectedStaff?.id === staff.id;

                    return (
                      <Fragment key={staff.id}>
                        <DetailTableRow
                          aria-expanded={expanded}
                          className={`staff-row-clickable${expanded ? ' is-expanded' : ''}`}
                          onOpen={() => setSelectedStaff(expanded ? null : staff)}
                          tabIndex={0}
                        >
                          <td {...columns.cell('employee')}>
                            <div className="staff-name-cell">
                              <strong>{String(staff.fullName ?? '')}</strong>
                            </div>
                          </td>
                          <td {...columns.cell('phone')}>
                            {String(staff.phoneNumber ?? staff.phone ?? '—')}
                          </td>
                          <td {...columns.cell('role')}>
                            {String(staffRole(staff, roles.data?.data ?? []))}
                          </td>
                          <td {...columns.cell('location')} className="staff-location-cell">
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
                          <td {...columns.cell('hiredAt')}>
                            {formatDate(staff.hireDate ?? staff.createdAt)}
                          </td>
                          <td {...columns.cell('status')}>{statusLabel(staff.status)}</td>
                          <td className="staff-row-chevron">
                            <ChevronDown aria-hidden="true" />
                          </td>
                        </DetailTableRow>
                        {expanded ? (
                          <tr className="staff-detail-row">
                            <td colSpan={columns.span(1)}>{renderStaffDetail(staff)}</td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={columns.span(1)}>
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
            <span>
              Mật khẩu mới
              <RequiredMark />
            </span>
            <input
              autoFocus
              autoComplete="new-password"
              className="input"
              disabled={resetPassword.isPending}
              onChange={(event) => setNewPassword(event.target.value)}
              type="password"
              value={newPassword}
            />
          </label>
          <label className="field">
            <span>
              Xác nhận mật khẩu
              <RequiredMark />
            </span>
            <input
              autoComplete="new-password"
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
        className="sm:max-w-3xl!"
        closeDisabled={create.isPending}
        footer={
          <>
            <button
              className="btn"
              disabled={create.isPending}
              onClick={() => setModalOpen(false)}
              type="button"
            >
              Hủy
            </button>
            <button
              className="btn btn-primary"
              disabled={!canSubmitCreate || create.isPending}
              form="staff-create-form"
              type="submit"
            >
              Lưu nhân viên
            </button>
          </>
        }
        onClose={() => setModalOpen(false)}
        open={modalOpen}
        scrollBody
        title="Thêm nhân viên"
      >
        <form
          autoComplete="off"
          id="staff-create-form"
          onSubmit={(event) => {
            event.preventDefault();

            if (canSubmitCreate && !create.isPending) {
              create.mutate();
            }
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="staff-last-name">
                Họ
                <RequiredMark />
              </label>
              <input
                className="input"
                id="staff-last-name"
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                value={form.lastName}
              />
            </div>
            <div className="field">
              <label htmlFor="staff-first-name">
                Tên
                <RequiredMark />
              </label>
              <input
                className="input"
                id="staff-first-name"
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                value={form.firstName}
              />
            </div>
            <div className="field">
              <label htmlFor="staff-phone">
                Số điện thoại
                <RequiredMark />
              </label>
              <input
                className="input"
                id="staff-phone"
                onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })}
                value={form.phoneNumber}
              />
            </div>
            <div className="field">
              <label htmlFor="staff-email">
                Email
                <RequiredMark />
              </label>
              <input
                className="input"
                id="staff-email"
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                type="email"
                value={form.email}
              />
            </div>
            <div className="field">
              <label htmlFor="staff-username">
                Tên đăng nhập
                <RequiredMark />
              </label>
              <input
                autoComplete="off"
                className="input"
                id="staff-username"
                name="staff-new-account-identifier"
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                value={form.username}
              />
            </div>
            <div className="field">
              <label htmlFor="staff-password">
                Mật khẩu (ít nhất 12 ký tự)
                <RequiredMark />
              </label>
              <input
                autoComplete="new-password"
                className="input"
                id="staff-password"
                minLength={12}
                name="staff-new-account-password"
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                type="password"
                value={form.password}
              />
            </div>
            <StaffAssignmentFields
              branches={
                workspaceBranch
                  ? [{ ...workspaceBranch, status: 'ACTIVE' }]
                  : (branches.data?.data ?? [])
              }
              fixedWorkplace={createWorkplace}
              form={form}
              onChange={setForm}
              prefix="staff"
              roles={assignableRoles}
              warehouses={
                workspaceWarehouse ? [{ ...workspaceWarehouse, status: 'ACTIVE' }] : formWarehouses
              }
              workplaceLocked={Boolean(createWorkplace)}
            />
            <div className="field">
              <label htmlFor="staff-dob">
                Ngày sinh
                <RequiredMark />
              </label>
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
              <SearchFilter
                onChange={(value) => setForm({ ...form, gender: value as StaffForm['gender'] })}
                options={STAFF_GENDER_OPTIONS}
                triggerClassName="ikiot-filter w-full"
                triggerId="staff-gender"
                value={form.gender}
              />
            </div>
            <div className="field form-grid-full">
              <label htmlFor="staff-address">
                Địa chỉ
                <RequiredMark />
              </label>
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
        </form>
      </Modal>

      <Modal
        className="sm:max-w-3xl"
        closeDisabled={edit.isPending}
        onClose={() => setEditOpen(false)}
        open={editOpen}
        title="Chỉnh sửa nhân viên"
      >
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();

            if (canSubmitEdit && !edit.isPending) {
              edit.mutate();
            }
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="edit-staff-last-name">
                Họ{staffNamesChanged ? <RequiredMark /> : null}
              </label>
              <input
                className="input"
                id="edit-staff-last-name"
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                value={form.lastName}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-staff-first-name">
                Tên{staffNamesChanged ? <RequiredMark /> : null}
              </label>
              <input
                className="input"
                id="edit-staff-first-name"
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                value={form.firstName}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-staff-username">
                Tên đăng nhập
                <RequiredMark />
              </label>
              <input
                autoComplete="off"
                className="input"
                id="edit-staff-username"
                name="staff-edit-account-identifier"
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
            <StaffAssignmentFields
              branches={branches.data?.data ?? []}
              fixedWorkplace={scopedWorkplace}
              form={form}
              managesLocation={selectedStaffManagesLocation}
              onChange={setForm}
              prefix="edit-staff"
              roleLocked={!canEditStaffRole}
              roles={editRoleOptions}
              warehouses={formWarehouses}
              workplaceLocked={!canEditStaffWorkplace}
            />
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
              <SearchFilter
                onChange={(value) => setForm({ ...form, gender: value as StaffForm['gender'] })}
                options={[{ value: '', label: 'Chưa chọn' }, ...STAFF_GENDER_OPTIONS]}
                triggerClassName="ikiot-filter w-full"
                triggerId="edit-staff-gender"
                value={form.gender}
              />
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
            <button
              className="btn"
              disabled={edit.isPending}
              onClick={() => setEditOpen(false)}
              type="button"
            >
              Hủy
            </button>
            <button
              className="btn btn-primary"
              disabled={!canSubmitEdit || edit.isPending}
              type="submit"
            >
              Lưu thay đổi
            </button>
          </div>
        </form>
      </Modal>
    </ProtectedAuthShell>
  );
}
