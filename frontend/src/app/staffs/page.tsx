'use client';

import { ChevronDown, Filter, Plus, Search, UserCog, UsersRound, Warehouse } from 'lucide-react';
import { useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { apiEndpoints } from '@/lib/api/endpoints';
import { useMockApiQuery } from '@/lib/mock-api/use-mock-api';

interface Staff {
  id: string;
  name: string;
  phone: string;
  role: string;
  branch: string;
  joinedAt: string;
  status: string;
}

interface StaffsData {
  items: Staff[];
}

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
  const staffsQuery = useMockApiQuery<StaffsData>(['staffs'], apiEndpoints.mock.staffs);
  const [openFilter, setOpenFilter] = useState<number | null>(null);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const staffs = staffsQuery.data?.items ?? [];

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhân viên">
      <div className="page staffs-page">
        <div className="page-title-row">
          <div>
            <div className="ikiot-breadcrumb">
              Trang chủ <span>›</span> Nhân viên <span>›</span> Danh sách
            </div>
            <h1>Nhân viên</h1>
          </div>
          <div className="record-actions">
            <button className="btn" type="button">
              <UserCog />
              Đổi quản lý chi nhánh
            </button>
            <button className="btn" type="button">
              <Warehouse />
              Đổi quản lý kho
            </button>
            <button className="btn btn-primary" onClick={() => setModalOpen(true)} type="button">
              <Plus />
              Thêm nhân viên
            </button>
          </div>
        </div>

        <section className="card module-card staffs-card">
          <div className="module-list-header staffs-toolbar">
            <div className="staffs-filters">
              <label className="module-search">
                <Search />
                <input
                  aria-label="Tìm nhân viên"
                  onChange={(event) => setSearch(event.target.value)}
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
            <button aria-label="Mở bộ lọc" className="btn staffs-filter-button" type="button">
              <Filter />
            </button>
          </div>

          <div className="table-scroll staffs-table-wrap">
            <table className="data-table staffs-table">
              <thead>
                <tr>
                  <th>Ảnh</th>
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
                      <td />
                      <td>{staff.name}</td>
                      <td>{staff.phone}</td>
                      <td>{staff.role}</td>
                      <td>{staff.branch}</td>
                      <td>{staff.joinedAt}</td>
                      <td>{staff.status}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>
                      <div className="empty-state staffs-empty-state">
                        <UsersRound />
                        <p>Không có nhân viên</p>
                        <span>Chưa có nhân viên nào phù hợp với bộ lọc hiện tại</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="staffs-pagination">
          <div>
            <span>Hiển thị</span>
            <button className="btn staffs-page-size" type="button">
              10
              <ChevronDown />
            </button>
          </div>
          <span>Không có nhân viên</span>
          <div>
            <span>Trang 1 / 1</span>
            <button className="btn" disabled type="button">
              Trước
            </button>
            <button className="btn" disabled type="button">
              Tiếp
            </button>
          </div>
        </div>
      </div>

      <Modal onClose={() => setModalOpen(false)} open={modalOpen} title="Thêm nhân viên">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="staff-name">Họ và tên</label>
            <input className="input" id="staff-name" />
          </div>
          <div className="field">
            <label htmlFor="staff-phone">Số điện thoại</label>
            <input className="input" id="staff-phone" />
          </div>
          <div className="field">
            <label htmlFor="staff-role">Vai trò</label>
            <select className="input" id="staff-role">
              <option>Nhân viên bán hàng</option>
              <option>Quản lý</option>
            </select>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => setModalOpen(false)} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" type="button">
            Lưu nhân viên
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
