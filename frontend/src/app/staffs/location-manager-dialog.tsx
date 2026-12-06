'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserCog } from 'lucide-react';
import { useDeferredValue, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { SearchList } from '@/components/ui/search-list';
import { listLocations } from '@/features/workspace/components/workspace-location-switcher';
import { getResource, updateResourceAction } from '@/features/workspace/retail.api';
import type { ManagedLocation } from '@/lib/api/types';

interface Employee {
  id: string;
  fullName: string;
  username: string;
  phone: string | null;
  status: string;
  role: { code: string; name: string };
  previousRole: { code: string; name: string } | null;
}

interface LocationManagement {
  current: Employee | null;
  candidates: Employee[];
  eligibleCount: number;
}

export function LocationManagerDialog({
  kind,
  initialLocationId = '',
  onClose,
}: {
  kind: ManagedLocation['kind'];
  initialLocationId?: string;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const title = kind === 'branches' ? 'Đổi quản lý chi nhánh' : 'Đổi quản lý kho';
  const label = kind === 'branches' ? 'Chi nhánh' : 'Kho hàng';
  const managerRole = kind === 'branches' ? 'Quản lý chi nhánh' : 'Quản lý kho';
  const [id, setId] = useState(initialLocationId);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Employee>();
  const keyword = useDeferredValue(search.trim());
  const path = `/users/location-managers/${kind}/${id}`;
  const locations = useQuery({
    queryKey: ['location-manager-options', kind],
    queryFn: () => listLocations(kind),
  });
  const management = useQuery({
    queryKey: ['location-manager', kind, id, keyword],
    queryFn: () =>
      getResource<LocationManagement>(`${path}?keyword=${encodeURIComponent(keyword)}`),
    enabled: Boolean(id),
  });
  const assign = useMutation({
    mutationFn: (userId: string) => updateResourceAction(path, { userId }),
    meta: { successMessage: 'Đã cập nhật quản lý địa điểm.' },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['location-manager', kind, id] }),
        client.invalidateQueries({ queryKey: ['users'] }),
        client.invalidateQueries({ queryKey: ['roles', 'all', 'summary'] }),
      ]);
      onClose();
    },
  });
  const current = management.data?.current;

  return (
    <Modal
      open
      className="w-full max-w-md"
      onClose={() => !assign.isPending && onClose()}
      title={title}
    >
      <form
        className="grid min-w-0 gap-4"
        onSubmit={(event) => {
          event.preventDefault();

          if (id && selected && !assign.isPending) {
            assign.mutate(selected.id);
          }
        }}
      >
        <label className="field">
          <span>
            {label}
            <RequiredMark />
          </span>
          <select
            className="input"
            disabled={Boolean(initialLocationId) || locations.isPending || assign.isPending}
            onChange={(event) => {
              setId(event.target.value);
              setSearch('');
              setSelected(undefined);
              assign.reset();
            }}
            value={id}
          >
            <option value="">Chọn {label.toLowerCase()}</option>
            {locations.data
              ?.filter(({ status }) => status === 'ACTIVE')
              .map((location) => (
                <option key={location.id} value={location.id}>
                  {String(location.name)}
                </option>
              ))}
          </select>
        </label>
        {id ? (
          <div className="grid min-w-0 gap-1 rounded-xl border border-border px-3 py-2">
            <span className="text-xs text-muted">Quản lý hiện tại</span>
            <strong className="detail-text text-sm">
              {management.isError
                ? 'Không tải được thông tin'
                : management.isPending
                  ? 'Đang tải…'
                  : (current?.fullName ?? 'Chưa có quản lý')}
            </strong>
            {current?.phone ? (
              <span className="detail-text text-xs text-muted">{current.phone}</span>
            ) : null}
          </div>
        ) : null}
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-medium">
            Nhân viên mới
            <RequiredMark />
          </legend>
          <SearchList
            ariaLabel="Tìm nhân viên mới"
            disabled={!id || assign.isPending}
            emptyMessage={
              !id
                ? 'Chọn địa điểm trước.'
                : management.data?.eligibleCount === 0
                  ? 'Chưa có nhân viên đủ điều kiện tại địa điểm này. Kiểm tra nơi làm việc trong hồ sơ nhân viên.'
                  : 'Không có nhân viên khớp từ khóa.'
            }
            error={management.error?.message}
            isItemSelected={(employee) => selected?.id === employee.id}
            items={management.data?.candidates ?? []}
            loading={Boolean(id && (management.isPending || keyword !== search.trim()))}
            maxLength={100}
            onChange={setSearch}
            onSelect={setSelected}
            placeholder="Tìm theo tên, số điện thoại hoặc email"
            renderItem={(employee) => (
              <span className="grid min-w-0 gap-0.5">
                <strong className="detail-text text-sm">{employee.fullName}</strong>
                <small className="detail-text text-muted">
                  {employee.phone || employee.username}
                  {employee.role?.name ? ` · ${employee.role.name}` : ''}
                </small>
              </span>
            )}
            showResults
            value={search}
          />
        </fieldset>
        {selected ? (
          <div className="grid min-w-0 gap-1 rounded-xl border border-border px-3 py-2 text-sm">
            <p className="detail-text">
              <strong>{selected.fullName}</strong> sẽ nhận vai trò <strong>{managerRole}</strong>.
            </p>
            {current?.previousRole ? (
              <p className="detail-text">
                <strong>{current.fullName}</strong> sẽ trở lại vai trò{' '}
                <strong>{current.previousRole.name}</strong>.
              </p>
            ) : null}
          </div>
        ) : null}
        {locations.isError || assign.isError ? (
          <p className="detail-text field-error" role="alert">
            {(assign.error ?? locations.error)?.message}
          </p>
        ) : null}
        <div className="modal-footer flex-wrap">
          <button className="btn" disabled={assign.isPending} onClick={onClose} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!selected || assign.isPending}
            type="submit"
          >
            <UserCog aria-hidden="true" size={16} />{' '}
            {assign.isPending ? 'Đang cập nhật…' : 'Xác nhận đổi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
