'use client';

import { Plus, RefreshCw, Search, UserCog, UsersRound, Warehouse } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

const filterGroups = [
  {
    key: 'role',
    label: 'Tất cả vai trò',
    options: ['Tất cả vai trò', 'Quản lý', 'Nhân viên bán hàng'],
  },
  {
    key: 'status',
    label: 'Tất cả trạng thái',
    options: ['Tất cả trạng thái', 'Đang hoạt động', 'Đã khóa'],
  },
  { key: 'branch', label: 'Tất cả chi nhánh', options: ['Tất cả chi nhánh', 'Chi nhánh chính'] },
  { key: 'warehouse', label: 'Tất cả kho', options: ['Tất cả kho', 'Kho chính'] },
] as const;

export default function StaffsPage() {
  const client = useQueryClient();
  const [openFilter, setOpenFilter] = useState<number | null>(null);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    username: '',
    password: '',
    fullName: '',
    phone: '',
    roleId: '',
    branchId: '',
  });
  const users = useQuery({
    queryKey: ['users', search, page, pageSize],
    queryFn: () => listResource('users', { keyword: search, limit: pageSize, page }),
  });
  const roles = useQuery({
    queryKey: ['roles'],
    queryFn: () => listResource('roles', { limit: 100 }),
  });
  const branches = useQuery({
    queryKey: ['branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('users', {
        username: form.username.trim(),
        password: form.password,
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || undefined,
        roleId: form.roleId,
        branchId: form.branchId || undefined,
      }),
    onSuccess: async () => {
      setModalOpen(false);
      setForm({ username: '', password: '', fullName: '', phone: '', roleId: '', branchId: '' });
      await client.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const staffs = users.data?.data ?? [];

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhân viên">
      <div className="ikiot-inner-page staffs-page">
        <div className="ikiot-breadcrumb">
          Trang chủ <span>›</span> Nhân viên
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Nhân viên</h1>
            <p>Quản lý danh sách nhân viên và phân quyền truy cập</p>
          </div>
          <div className="ikiot-heading-actions">
            <button
              className="btn"
              disabled
              title="Chọn nhân viên trong danh sách để đổi chi nhánh"
              type="button"
            >
              <UserCog />
              Đổi quản lý chi nhánh
            </button>
            <button
              className="btn"
              disabled
              title="Chọn nhân viên trong danh sách để đổi kho"
              type="button"
            >
              <Warehouse />
              Đổi quản lý kho
            </button>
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
          {filterGroups.map((filter, index) => (
            <DropdownFilter
              key={filter.key}
              onChange={(value) => {
                setFilterValues((current) => ({ ...current, [filter.key]: value }));
                setOpenFilter(null);
              }}
              onToggle={() => setOpenFilter(openFilter === index ? null : index)}
              open={openFilter === index}
              options={[...filter.options]}
              triggerClassName="ikiot-filter staffs-filter"
              value={filterValues[filter.key] ?? filter.label}
            />
          ))}
        </div>

        <section aria-label="Danh sách nhân viên" className="ikiot-report-card staffs-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table">
              <thead>
                <tr>
                  <th>Nhân viên</th>
                  <th>Số điện thoại</th>
                  <th>Vai trò</th>
                  <th>Chi nhánh</th>
                  <th>Ngày vào làm</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {staffs.length > 0 ? (
                  staffs.map((staff) => (
                    <tr key={staff.id}>
                      <td>
                        <div className="staff-name-cell">
                          <span className="staff-avatar">
                            {String(staff.fullName ?? 'NV')
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                          <strong>{String(staff.fullName ?? '')}</strong>
                        </div>
                      </td>
                      <td>{String(staff.phone ?? '—')}</td>
                      <td>
                        {String(
                          roles.data?.data.find((role) => role.id === staff.roleId)?.name ?? '—',
                        )}
                      </td>
                      <td>
                        {String(
                          branches.data?.data.find((branch) => branch.id === staff.branchId)
                            ?.name ?? 'Toàn chuỗi',
                        )}
                      </td>
                      <td>{new Date(String(staff.createdAt)).toLocaleDateString('vi-VN')}</td>
                      <td>{String(staff.status ?? '')}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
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
          total={users.data?.meta.total ?? 0}
          totalLabel="nhân viên"
          totalPages={users.data?.meta.totalPages ?? 1}
        />
      </div>

      <Modal onClose={() => setModalOpen(false)} open={modalOpen} title="Thêm nhân viên">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="staff-name">Họ và tên</label>
            <input
              className="input"
              id="staff-name"
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
              value={form.fullName}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-phone">Số điện thoại</label>
            <input
              className="input"
              id="staff-phone"
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              value={form.phone}
            />
          </div>
          <div className="field">
            <label htmlFor="staff-role">Vai trò</label>
            <select
              className="input"
              id="staff-role"
              onChange={(event) => setForm({ ...form, roleId: event.target.value })}
              value={form.roleId}
            >
              <option value="">Chọn vai trò</option>
              {roles.data?.data.map((role) => (
                <option key={role.id} value={role.id}>
                  {String(role.name ?? '')}
                </option>
              ))}
            </select>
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
        </div>
        {users.isError ? (
          <p className="field-error" role="alert">
            {users.error.message}
          </p>
        ) : null}
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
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
              !form.fullName.trim() ||
              !form.roleId ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu nhân viên
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
