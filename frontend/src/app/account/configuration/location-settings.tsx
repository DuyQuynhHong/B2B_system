'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  Info,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Settings,
  Store,
  Trash2,
  Users,
  Warehouse,
} from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { useCurrentUserQuery } from '@/features/auth/auth.queries';
import {
  listLocations,
  LocationEditor,
} from '@/features/workspace/components/workspace-location-switcher';
import {
  createResource,
  deleteResource,
  listResource,
  updateResource,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import {
  useWorkspaceLocation,
  useWorkspaceLocationStore,
} from '@/features/workspace/workspace-location.store';

import styles from './configuration.module.css';

type LocationKind = 'branches' | 'warehouses';

const labels = {
  branches: 'chi nhánh',
  warehouses: 'kho tổng',
};

function recordText(record: RetailRecord, field: string) {
  const value = record[field];

  return typeof value === 'string' && value.trim() ? value : '—';
}

function LocationEmployees({ kind, id }: { kind: LocationKind; id: string }) {
  const [page, setPage] = useState(1);
  const employees = useQuery({
    queryKey: ['location-settings', kind, id, 'users', page],
    queryFn: () => listResource(`${kind}/${encodeURIComponent(id)}/users`, { page, limit: 20 }),
  });

  if (employees.isPending) {
    return <p role="status">Đang tải nhân viên…</p>;
  }

  if (employees.isError) {
    return <p role="alert">{employees.error.message}</p>;
  }

  if (!employees.data.data.length) {
    return <p>Chưa có nhân viên được gán.</p>;
  }

  return (
    <>
      <ul className={styles.branchEmployees}>
        {employees.data.data.map((employee) => (
          <li key={employee.id}>
            <strong>{recordText(employee, 'fullName')}</strong>
            <span>{recordText(employee, 'username')}</span>
          </li>
        ))}
      </ul>
      {employees.data.meta.totalPages > 1 ? (
        <div className={styles.branchActions}>
          <button
            className="btn"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            type="button"
          >
            Trước
          </button>
          <span>
            Trang {page} / {employees.data.meta.totalPages}
          </span>
          <button
            className="btn"
            disabled={page >= employees.data.meta.totalPages}
            onClick={() => setPage(page + 1)}
            type="button"
          >
            Tiếp
          </button>
        </div>
      ) : null}
    </>
  );
}

function BranchStatus({ record }: { record: RetailRecord }) {
  const active = record.status === 'ACTIVE';

  return (
    <span className={styles.branchStatus} data-active={active}>
      {active ? 'Hoạt động' : 'Ngừng hoạt động'}
    </span>
  );
}

function LocationForm({
  kind,
  record,
  onSave,
  onCancel,
}: {
  kind: LocationKind;
  record?: RetailRecord;
  onSave: (saved: RetailRecord) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(String(record?.name ?? ''));
  const [phone, setPhone] = useState(String(record?.phone ?? ''));
  const [address, setAddress] = useState(String(record?.address ?? ''));
  const isBranch = kind === 'branches';
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        ...(isBranch ? { phone: phone.trim() || null } : {}),
        address: address.trim() || null,
      };

      return record ? updateResource(kind, record.id, body) : createResource(kind, body);
    },
    onSuccess: onSave,
  });

  return (
    <form
      className={styles.branchEditForm}
      onSubmit={(event) => {
        event.preventDefault();

        if (name.trim() && !save.isPending) {
          save.mutate();
        }
      }}
    >
      <div className={styles.fields}>
        <label className={styles.field}>
          Tên {labels[kind]} *
          <input
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </label>
        {isBranch ? (
          <label className={styles.field}>
            Số điện thoại
            <input
              onChange={(event) => setPhone(event.target.value)}
              pattern="[0-9]{10,11}"
              title="Nhập 10 đến 11 chữ số"
              type="tel"
              value={phone}
            />
          </label>
        ) : null}
        <label className={isBranch ? `${styles.field} ${styles.wide}` : styles.field}>
          Địa chỉ
          <input
            maxLength={200}
            onChange={(event) => setAddress(event.target.value)}
            value={address}
          />
        </label>
      </div>
      {save.isError ? <p role="alert">{save.error.message}</p> : null}
      <div className={styles.branchActions}>
        <button className="btn btn-primary" disabled={!name.trim() || save.isPending} type="submit">
          {save.isPending ? 'Đang lưu…' : record ? 'Lưu thay đổi' : 'Thêm kho tổng'}
        </button>
        <button className="btn" disabled={save.isPending} onClick={onCancel} type="button">
          Hủy
        </button>
      </div>
    </form>
  );
}

export function LocationSettings({ kind }: { kind: LocationKind }) {
  const label = labels[kind];
  const isBranch = kind === 'branches';
  const LocationIcon = isBranch ? Store : Warehouse;
  const user = useCurrentUserQuery();
  const queryClient = useQueryClient();
  const location = useWorkspaceLocation();
  const setLocation = useWorkspaceLocationStore((state) => state.setLocation);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showEmployees, setShowEmployees] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RetailRecord>();
  const can = (permission: string) => Boolean(user.data?.permissions.includes(permission));
  const locations = useQuery({
    queryKey: ['workspace-locations', user.data?.businessId, kind],
    queryFn: () => listLocations(kind),
    enabled: can(`${kind}.read`),
  });
  const records = locations.data ?? [];
  const warehouseOptions = useQuery({
    queryKey: ['workspace-locations', user.data?.businessId, 'warehouses'],
    queryFn: () => listLocations('warehouses'),
    enabled: adding && isBranch && can('warehouses.read'),
  });

  async function refreshLocations() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['workspace-locations'] }),
      queryClient.invalidateQueries({ queryKey: ['lookup', kind] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-warehouses'] }),
    ]);
  }

  const remove = useMutation({
    mutationFn: (record: RetailRecord) => deleteResource(kind, record.id),
    onSuccess: async (_, record) => {
      if (location?.kind === kind && location.id === record.id) {
        setLocation(null);
      }

      setExpanded(null);
      setDeleteTarget(undefined);
      await refreshLocations();
    },
  });

  async function afterCreate(record: RetailRecord) {
    setAdding(false);
    setExpanded(record.id);
    setShowEmployees(false);
    setEditing(false);
    await refreshLocations();
  }

  return (
    <section
      className={`${styles.card} ${styles.branchCard}`}
      aria-labelledby="location-settings-heading"
    >
      <header>
        <h2 id="location-settings-heading">Quản lý {label}</h2>
        <p>Xem thông tin, nhân viên và trạng thái của từng {label}.</p>
      </header>
      <div className={styles.branchContent}>
        <div className={styles.branchToolbar}>
          <h3>
            Danh sách {label}
            {locations.isSuccess ? ` (${records.length})` : ''}
          </h3>
          {can(`${kind}.write`) && (!isBranch || !user.data?.branchId) && locations.isSuccess ? (
            <button className="btn btn-primary" onClick={() => setAdding(true)} type="button">
              <Plus size={16} /> Thêm {label}
            </button>
          ) : null}
        </div>
        {user.isError ? <p role="alert">{user.error.message}</p> : null}
        {user.isSuccess && !can(`${kind}.read`) ? <p>Bạn chưa có quyền xem {label}.</p> : null}
        {user.isPending || locations.isLoading ? <p role="status">Đang tải {label}…</p> : null}
        {locations.isError ? (
          <div className={styles.branchActions} role="alert">
            <p>{locations.error.message}</p>
            <button className="btn" onClick={() => void locations.refetch()} type="button">
              Thử lại
            </button>
          </div>
        ) : null}
        {locations.isSuccess && !records.length ? <p>Chưa có {label} nào.</p> : null}
        {records.length ? (
          <div className={styles.branchList} data-warehouse={!isBranch}>
            <div aria-hidden="true" className={styles.branchColumns}>
              <span>Tên {label}</span>
              {isBranch ? <span>Số điện thoại</span> : null}
              <span className={styles.locationAddress}>Địa chỉ</span>
              <span>Trạng thái</span>
            </div>
            {records.map((record) => {
              const isOpen = expanded === record.id;
              const detailsId = `location-details-${record.id}`;
              const Icon = isOpen ? ChevronDown : ChevronRight;

              return (
                <div className={styles.branchEntry} key={record.id}>
                  <button
                    aria-controls={isOpen ? detailsId : undefined}
                    aria-expanded={isOpen}
                    className={styles.branchRow}
                    onClick={() => {
                      setExpanded(isOpen ? null : record.id);
                      setShowEmployees(false);
                      setEditing(false);
                    }}
                    type="button"
                  >
                    <span>
                      <Icon size={16} />
                      {recordText(record, 'name')}
                    </span>
                    {isBranch ? (
                      <span className={styles.locationPhone}>{recordText(record, 'phone')}</span>
                    ) : null}
                    <span className={styles.locationAddress}>{recordText(record, 'address')}</span>
                    <span>
                      <BranchStatus record={record} />
                    </span>
                  </button>
                  {isOpen ? (
                    <div className={styles.branchDetails} id={detailsId}>
                      <div
                        className={styles.branchViews}
                        role="group"
                        aria-label={`Nội dung ${label}`}
                      >
                        <button
                          aria-pressed={!showEmployees}
                          onClick={() => setShowEmployees(false)}
                          type="button"
                        >
                          <Info size={16} /> Thông tin
                        </button>
                        <button
                          aria-pressed={showEmployees}
                          onClick={() => setShowEmployees(true)}
                          type="button"
                        >
                          <Users size={16} /> Nhân viên
                        </button>
                      </div>
                      {showEmployees ? (
                        <LocationEmployees kind={kind} id={record.id} />
                      ) : editing ? (
                        <LocationForm
                          kind={kind}
                          record={record}
                          onCancel={() => setEditing(false)}
                          onSave={async (saved) => {
                            if (location?.kind === kind && location.id === saved.id) {
                              setLocation({ ...location, name: recordText(saved, 'name') });
                            }

                            await refreshLocations();
                            setEditing(false);
                          }}
                        />
                      ) : (
                        <>
                          <dl className={styles.branchFacts}>
                            <div>
                              <dt>
                                <LocationIcon size={16} /> Tên {label}
                              </dt>
                              <dd>{recordText(record, 'name')}</dd>
                            </div>
                            <div>
                              <dt>
                                <MapPin size={16} /> Địa chỉ
                              </dt>
                              <dd>{recordText(record, 'address')}</dd>
                            </div>
                            {isBranch ? (
                              <div>
                                <dt>
                                  <Phone size={16} /> Số điện thoại
                                </dt>
                                <dd>{recordText(record, 'phone')}</dd>
                              </div>
                            ) : null}
                            <div className={styles.locationStatusFact}>
                              <dt>
                                <Settings size={16} /> Trạng thái
                              </dt>
                              <dd>
                                <BranchStatus record={record} />
                              </dd>
                            </div>
                          </dl>
                          <div className={`${styles.branchActions} ${styles.branchDetailActions}`}>
                            {can(`${kind}.write`) ? (
                              <button
                                className="btn"
                                onClick={() => setEditing(true)}
                                type="button"
                              >
                                <Pencil size={14} /> Chỉnh sửa
                              </button>
                            ) : null}
                            {can(`${kind}.write`) &&
                            can(`${kind}.status`) &&
                            !user.data?.branchId ? (
                              <button
                                className={`btn ${styles.deleteBranchButton}`}
                                onClick={() => {
                                  remove.reset();
                                  setDeleteTarget(record);
                                }}
                                type="button"
                              >
                                <Trash2 size={14} /> Xóa {label}
                              </button>
                            ) : null}
                          </div>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
      {adding && isBranch ? (
        <LocationEditor
          branchId={null}
          canChangeStatus={false}
          editor={{ kind: 'branches' }}
          onClose={() => setAdding(false)}
          onSaved={afterCreate}
          showStatus={false}
          warehouses={warehouseOptions.data ?? []}
        />
      ) : null}
      {adding && !isBranch ? (
        <Modal open title={`Thêm ${label}`} onClose={() => setAdding(false)}>
          <LocationForm kind={kind} onCancel={() => setAdding(false)} onSave={afterCreate} />
        </Modal>
      ) : null}
      {deleteTarget ? (
        <Modal
          description={`Xóa vĩnh viễn ${label} “${recordText(deleteTarget, 'name')}”?`}
          onClose={() => {
            if (!remove.isPending) {
              setDeleteTarget(undefined);
            }
          }}
          open
          title={`Xóa ${label}`}
        >
          {remove.isError ? <p role="alert">{remove.error.message}</p> : null}
          <div className={styles.branchActions}>
            <button
              className="btn"
              disabled={remove.isPending}
              onClick={() => setDeleteTarget(undefined)}
              type="button"
            >
              Hủy
            </button>
            <button
              className={`btn ${styles.deleteBranchButton}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(deleteTarget)}
              type="button"
            >
              {remove.isPending ? 'Đang xóa…' : 'Xác nhận xóa'}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
