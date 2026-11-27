'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  ChevronsUpDown,
  Pencil,
  Plus,
  RotateCcw,
  Store,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { z } from 'zod';

import { Modal } from '@/components/ui/modal';
import { Toast } from '@/components/ui/toast';
import { useAuthStore } from '@/features/auth/auth.store';
import { ApiError } from '@/lib/api/api-error';

import {
  createResource,
  listResource,
  updateResource,
  updateResourceAction,
  type RetailRecord,
} from '../retail.api';
import { useWorkspaceLocation, useWorkspaceLocationStore } from '../workspace-location.store';
import styles from './workspace-location-switcher.module.css';

const locations = [
  { kind: 'branches', title: 'Chi nhánh', label: 'chi nhánh', Icon: Store },
  { kind: 'warehouses', title: 'Kho hàng', label: 'kho hàng', Icon: Warehouse },
] as const;

type LocationKind = (typeof locations)[number]['kind'];
type Editor = { kind: LocationKind; record?: RetailRecord };

const locationEmail = z.email().max(254);

function locationName(record: RetailRecord) {
  return String(record.name ?? record.code ?? '—');
}

export async function listLocations(kind: LocationKind) {
  const pages = await Promise.all(
    ['ACTIVE', 'INACTIVE'].map(async (status) => {
      const first = await listResource(kind, { page: 1, limit: 100, status });
      const rows = [...first.data];

      for (let page = 2; page <= first.meta.totalPages; page += 1) {
        const next = await listResource(kind, { page, limit: 100, status });

        rows.push(...next.data);
      }

      return rows;
    }),
  );

  return pages.flat();
}

export function LocationEditor({
  editor,
  warehouses,
  branchId,
  canChangeStatus,
  showStatus = true,
  onClose,
  onSaved,
}: {
  editor: Editor;
  warehouses: RetailRecord[];
  branchId: string | null;
  canChangeStatus: boolean;
  showStatus?: boolean;
  onClose: () => void;
  onSaved: (record: RetailRecord) => Promise<void>;
}) {
  const { kind, record } = editor;
  const label = kind === 'branches' ? 'chi nhánh' : 'kho hàng';
  const [name, setName] = useState(String(record?.name ?? ''));
  const [status, setStatus] = useState(String(record?.status ?? 'ACTIVE'));
  const [address, setAddress] = useState(String(record?.address ?? ''));
  const [phone, setPhone] = useState(String(record?.phone ?? ''));
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneErrorId = useId();
  const validPhone = /^[0-9]{10,11}$/.test(phone.trim());
  const showPhoneError = phoneTouched && !validPhone;
  const [email, setEmail] = useState(String(record?.email ?? ''));
  const [emailTouched, setEmailTouched] = useState(false);
  const emailErrorId = useId();
  const validEmail = !email.trim() || locationEmail.safeParse(email.trim()).success;
  const showEmailError = emailTouched && !validEmail;
  const [isDamagedWarehouse, setDamagedWarehouse] = useState(Boolean(record?.isDamagedWarehouse));
  const [defaultWarehouse, setDefaultWarehouse] = useState(
    String(record?.defaultDamagedWarehouseId ?? ''),
  );
  const locationBranch = kind === 'branches' ? record?.id : record ? record.branchId : branchId;
  const options = warehouses.filter(
    (warehouse) =>
      warehouse.id !== record?.id &&
      warehouse.status === 'ACTIVE' &&
      warehouse.isDamagedWarehouse &&
      (!warehouse.branchId || warehouse.branchId === locationBranch),
  );
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        address: address.trim() || null,
        phone: phone.trim(),
        email: email.trim() || null,
        status: showStatus && (!record || canChangeStatus) ? status : undefined,
        defaultDamagedWarehouseId: defaultWarehouse || null,
        ...(kind === 'warehouses'
          ? { isDamagedWarehouse, branchId: record ? undefined : branchId }
          : {}),
      };

      return record ? updateResource(kind, record.id, body) : createResource(kind, body);
    },
    onSuccess: onSaved,
  });
  const canSave = Boolean(name.trim() && validPhone && validEmail && !save.isPending);

  return (
    <Modal
      className={styles.editor}
      onClose={() => {
        if (!save.isPending) {
          onClose();
        }
      }}
      open
      title={record ? `Chỉnh sửa ${label}` : `Thêm ${label} mới`}
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();

          if (canSave) {
            save.mutate();
          }
        }}
      >
        <label className="field">
          Tên {label}
          <input
            className="input"
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            placeholder={`Nhập tên ${label}`}
            required
            value={name}
          />
        </label>
        {showStatus ? (
          <label className="field">
            Trạng thái
            <select
              className="input"
              disabled={Boolean(record && !canChangeStatus)}
              onChange={(event) => setStatus(event.target.value)}
              value={status}
            >
              <option value="ACTIVE">Hoạt động</option>
              <option value="INACTIVE">Ngừng hoạt động</option>
            </select>
          </label>
        ) : null}
        <label className="field">
          Địa chỉ
          <input
            className="input"
            maxLength={200}
            onChange={(event) => setAddress(event.target.value)}
            placeholder={`Nhập địa chỉ ${label}`}
            value={address}
          />
        </label>
        <label className="field">
          <span>
            Số điện thoại <span className={styles.required}>*</span>
          </span>
          <input
            aria-describedby={showPhoneError ? phoneErrorId : undefined}
            aria-invalid={showPhoneError}
            className={showPhoneError ? 'input input-error' : 'input'}
            inputMode="numeric"
            maxLength={30}
            onBlur={() => setPhoneTouched(true)}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="VD: 0987654321"
            required
            type="tel"
            value={phone}
          />
          {showPhoneError ? (
            <small className={styles.fieldError} id={phoneErrorId} role="alert">
              {phone.trim()
                ? 'Số điện thoại phải có 10–11 chữ số.'
                : 'Vui lòng nhập số điện thoại.'}
            </small>
          ) : null}
        </label>
        <label className="field">
          Email (tùy chọn)
          <input
            aria-describedby={showEmailError ? emailErrorId : undefined}
            aria-invalid={showEmailError}
            className={showEmailError ? 'input input-error' : 'input'}
            maxLength={254}
            onBlur={() => setEmailTouched(true)}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Nhập email"
            type="email"
            value={email}
          />
          {showEmailError ? (
            <small className={styles.fieldError} id={emailErrorId} role="alert">
              Email không đúng định dạng.
            </small>
          ) : null}
        </label>
        {kind === 'warehouses' ? (
          <label className={styles.damagedSetting}>
            <span>
              <strong>Kho hàng hỏng</strong>
              <small>Chứa hàng lỗi và hàng hoàn bị hỏng. Kho này không dùng để bán hàng.</small>
            </span>
            <input
              checked={isDamagedWarehouse}
              className={styles.switch}
              onChange={(event) => setDamagedWarehouse(event.target.checked)}
              type="checkbox"
            />
          </label>
        ) : null}
        <label className="field">
          Kho hàng hỏng mặc định (tùy chọn)
          <select
            className="input"
            onChange={(event) => setDefaultWarehouse(event.target.value)}
            value={defaultWarehouse}
          >
            <option value="">Chưa chọn</option>
            {defaultWarehouse && !options.some((warehouse) => warehouse.id === defaultWarehouse) ? (
              <option value={defaultWarehouse}>Kho đã cấu hình</option>
            ) : null}
            {options.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {locationName(warehouse)}
              </option>
            ))}
          </select>
          {options.length === 0 && !defaultWarehouse ? (
            <small>Chưa có kho hàng hỏng phù hợp để chọn.</small>
          ) : null}
        </label>
        {save.isError ? (
          <p className={styles.required} role="alert">
            {save.error instanceof ApiError && save.error.details.length > 0
              ? save.error.details.join(', ')
              : save.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" disabled={save.isPending} onClick={onClose} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" disabled={!canSave} type="submit">
            Lưu {label}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function WorkspaceLocationSwitcher() {
  const user = useAuthStore((state) => state.session?.user);
  const queryClient = useQueryClient();
  const setLocation = useWorkspaceLocationStore((state) => state.setLocation);
  const location = useWorkspaceLocation();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [statusTarget, setStatusTarget] = useState<Required<Editor>>();
  const [toast, setToast] = useState('');
  const can = (permission: string) => Boolean(user?.permissions.includes(permission));
  const branches = useQuery({
    queryKey: ['workspace-locations', user?.businessId, 'branches'],
    queryFn: () => listLocations('branches'),
    enabled: open && can('branches.read'),
  });
  const warehouses = useQuery({
    queryKey: ['workspace-locations', user?.businessId, 'warehouses'],
    queryFn: () => listLocations('warehouses'),
    enabled: (open || Boolean(editor)) && can('warehouses.read'),
  });
  const refresh = async (kind: LocationKind) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['workspace-locations'] }),
      queryClient.invalidateQueries({ queryKey: ['lookup', kind] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-warehouses'] }),
    ]);
  };
  const updateStatus = useMutation({
    mutationFn: ({ kind, record }: Required<Editor>) =>
      updateResourceAction(`/${kind}/${encodeURIComponent(record.id)}/status`, {
        status: record.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      }),
    onSuccess: async (_, { kind, record }) => {
      if (record.id === location?.id && record.status === 'ACTIVE') {
        setLocation(null);
      }

      setStatusTarget(undefined);
      setToast(record.status === 'ACTIVE' ? 'Đã ngừng hoạt động.' : 'Đã khôi phục hoạt động.');
      await refresh(kind);
    },
  });
  const closeMenu = () => document.getElementById(menuId)?.hidePopover();
  const branchId = user?.branchId ?? (location?.kind === 'branches' ? location.id : null);

  return (
    <div className="sidebar-workspace-switcher">
      <button
        aria-expanded={open}
        className="sidebar-workspace-button"
        onClick={(event) => {
          const menu = document.getElementById(menuId);
          const anchor = event.currentTarget.getBoundingClientRect();

          if (menu) {
            const menuWidth = Math.min(264, window.innerWidth - 16);
            const fitsAtSide = anchor.right + menuWidth + 12 <= window.innerWidth;

            menu.style.left = `${fitsAtSide ? anchor.right + 8 : 8}px`;
            menu.style.top = `${fitsAtSide ? anchor.top : anchor.bottom + 6}px`;
          }
        }}
        popoverTarget={menuId}
        type="button"
      >
        <span className="sidebar-brand-mark">
          <Building2 aria-hidden="true" />
        </span>
        <span className="sidebar-workspace-copy">
          <strong>{location?.name ?? (user?.branchId ? 'Chi nhánh' : 'Tổng')}</strong>
          <small>
            {location?.kind === 'warehouses'
              ? 'Kho hàng'
              : user?.branchId || location
                ? 'Chi nhánh'
                : 'Toàn bộ chuỗi'}
          </small>
        </span>
        <ChevronsUpDown aria-hidden="true" />
      </button>
      <div
        className={styles.menu}
        id={menuId}
        onToggle={(event) => setOpen(event.currentTarget.matches(':popover-open'))}
        popover="auto"
      >
        <button
          className={styles.location}
          onClick={() => {
            setLocation(null);
            closeMenu();
          }}
          type="button"
        >
          <Building2 aria-hidden="true" size={17} />
          <span>{user?.branchId ? 'Chi nhánh của tôi' : 'Toàn bộ chuỗi'}</span>
        </button>
        {locations.map(({ kind, title, label, Icon }) => {
          const query = kind === 'branches' ? branches : warehouses;
          const canAdd = can(`${kind}.write`) && (kind === 'warehouses' || !user?.branchId);

          if (!can(`${kind}.read`) && !canAdd) {
            return null;
          }

          return (
            <section className={styles.group} key={kind}>
              <p>{title}</p>
              {query.isFetching && !query.data ? <small>Đang tải…</small> : null}
              {query.isError ? <small role="alert">{query.error.message}</small> : null}
              {(query.data ?? []).map((record) => (
                <div
                  className={styles.row}
                  data-selected={location?.id === record.id}
                  key={record.id}
                >
                  <button
                    className={styles.location}
                    disabled={record.status !== 'ACTIVE'}
                    onClick={() => {
                      if (user) {
                        setLocation({
                          businessId: user.businessId,
                          userId: user.id,
                          kind,
                          id: record.id,
                          name: locationName(record),
                        });
                        closeMenu();
                      }
                    }}
                    type="button"
                  >
                    <Icon aria-hidden="true" size={17} />
                    <span>{locationName(record)}</span>
                  </button>
                  {can(`${kind}.write`) ? (
                    <button
                      aria-label={`Sửa ${locationName(record)}`}
                      className={styles.iconButton}
                      onClick={() => {
                        closeMenu();
                        setEditor({ kind, record });
                      }}
                      type="button"
                    >
                      <Pencil size={14} />
                    </button>
                  ) : null}
                  {can(`${kind}.status`) ? (
                    <button
                      aria-label={`${record.status === 'ACTIVE' ? 'Ngừng hoạt động' : 'Khôi phục'} ${locationName(record)}`}
                      className={styles.iconButton}
                      onClick={() => {
                        closeMenu();
                        updateStatus.reset();
                        setStatusTarget({ kind, record });
                      }}
                      type="button"
                    >
                      {record.status === 'ACTIVE' ? <Trash2 size={14} /> : <RotateCcw size={14} />}
                    </button>
                  ) : null}
                </div>
              ))}
              {canAdd ? (
                <button
                  className={styles.location}
                  onClick={() => {
                    closeMenu();
                    setEditor({ kind });
                  }}
                  type="button"
                >
                  <Plus aria-hidden="true" size={17} />
                  <span>Thêm {label}</span>
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
      {editor || statusTarget || toast
        ? createPortal(
            <div className={styles.dialogLayer}>
              {editor ? (
                <LocationEditor
                  branchId={branchId}
                  canChangeStatus={can(`${editor.kind}.status`)}
                  editor={editor}
                  onClose={() => setEditor(undefined)}
                  onSaved={async (record) => {
                    if (location && location.id === record.id) {
                      setLocation(
                        record.status === 'ACTIVE'
                          ? { ...location, name: locationName(record) }
                          : null,
                      );
                    }

                    setEditor(undefined);
                    setToast('Đã lưu thông tin địa điểm.');
                    await refresh(editor.kind);
                  }}
                  warehouses={warehouses.data ?? []}
                />
              ) : null}
              {statusTarget ? (
                <Modal
                  title={
                    statusTarget.record.status === 'ACTIVE'
                      ? 'Ngừng hoạt động?'
                      : 'Khôi phục hoạt động?'
                  }
                  description={locationName(statusTarget.record)}
                  open
                  onClose={() => {
                    if (!updateStatus.isPending) {
                      setStatusTarget(undefined);
                    }
                  }}
                >
                  {updateStatus.isError ? (
                    <p className={styles.required} role="alert">
                      {updateStatus.error.message}
                    </p>
                  ) : null}
                  <div className="modal-footer">
                    <button
                      className="btn"
                      disabled={updateStatus.isPending}
                      onClick={() => setStatusTarget(undefined)}
                      type="button"
                    >
                      Hủy
                    </button>
                    <button
                      className="btn btn-primary"
                      disabled={updateStatus.isPending}
                      onClick={() => updateStatus.mutate(statusTarget)}
                      type="button"
                    >
                      Xác nhận
                    </button>
                  </div>
                </Modal>
              ) : null}
              {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
