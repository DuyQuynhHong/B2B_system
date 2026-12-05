'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  CreditCard,
  ChevronRight,
  Download,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  supplierSchema,
  type SupplierFormInput,
  type SupplierPayload,
} from '@/features/procurement/suppliers.schema';
import {
  createResource,
  exportResource,
  listResource,
  updateResource,
  updateResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

import styles from './suppliers.module.css';
import { formatSupplierDebt, SupplierDebtDialog } from './supplier-debt-dialog';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

const fields = [
  {
    key: 'name',
    label: 'Tên nhà cung cấp',
    placeholder: 'Nhập tên nhà cung cấp',
    maxLength: 250,
    required: true,
    type: 'text',
  },
  {
    key: 'contactName',
    label: 'Người liên hệ',
    placeholder: 'Họ và tên người liên hệ',
    maxLength: 250,
    required: false,
    type: 'text',
  },
  {
    key: 'phone',
    label: 'Số điện thoại',
    placeholder: 'VD: 0901234567',
    maxLength: 30,
    required: true,
    type: 'tel',
  },
  {
    key: 'email',
    label: 'Email',
    placeholder: 'VD: contact@example.com',
    maxLength: 254,
    required: false,
    type: 'email',
  },
] as const;

const emptyDates = { from: '', to: '' };
const supplierStatuses = [
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];
const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const vndFormat = new Intl.NumberFormat('vi-VN');

function formatCreditLimit(value: unknown) {
  const amount = String(value ?? '');

  return /^\d+$/.test(amount) ? `${vndFormat.format(BigInt(amount))} ₫` : '—';
}

function createdDate(value: unknown) {
  const date = new Date(String(value ?? ''));

  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

function SupplierFieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p className="field-error" id={`${id}-error`} role="alert">
      {message}
    </p>
  ) : null;
}

function SupplierEditor({
  supplier,
  pending,
  error,
  onClose,
  onSave,
}: {
  supplier: RetailRecord | null;
  pending: boolean;
  error: string | undefined;
  onClose: () => void;
  onSave: (body: SupplierPayload) => void;
}) {
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<SupplierFormInput, unknown, SupplierPayload>({
    defaultValues: {
      name: String(supplier?.name ?? ''),
      contactName: String(supplier?.contactName ?? ''),
      phone: String(supplier?.phone ?? ''),
      email: String(supplier?.email ?? ''),
      creditLimit: String(supplier?.creditLimit ?? ''),
      address: String(supplier?.address ?? ''),
    },
    mode: 'onTouched',
    resolver: zodResolver(supplierSchema),
  });

  return (
    <Modal
      className={styles.editor}
      description={supplier ? undefined : 'Điền thông tin nhà cung cấp mới.'}
      onClose={onClose}
      open
      title={supplier ? 'Chỉnh sửa nhà cung cấp' : 'Thêm nhà cung cấp mới'}
    >
      <form noValidate onSubmit={(event) => void handleSubmit(onSave)(event)}>
        <div className={`form-grid ${styles.editorFields}`}>
          {fields.map((field) => {
            const id = `supplier-${field.key}`;
            const message = errors[field.key]?.message;

            return (
              <div
                className={field.key === 'name' ? 'field col-span-full' : 'field'}
                key={field.key}
              >
                <label htmlFor={id}>
                  {field.label}
                  {field.required ? <RequiredMark /> : null}
                </label>
                <input
                  aria-describedby={message ? `${id}-error` : undefined}
                  aria-invalid={Boolean(message)}
                  className={message ? 'input input-error' : 'input'}
                  disabled={pending}
                  id={id}
                  inputMode={field.key === 'phone' ? 'numeric' : undefined}
                  maxLength={field.maxLength}
                  placeholder={field.placeholder}
                  required={field.required}
                  type={field.type}
                  {...register(field.key)}
                />
                <SupplierFieldError id={id} message={message} />
              </div>
            );
          })}
          <div className="field">
            <label htmlFor="supplier-creditLimit">Hạn mức tín dụng (VND)</label>
            <div className={styles.creditInput}>
              <input
                aria-describedby={errors.creditLimit ? 'supplier-creditLimit-error' : undefined}
                aria-invalid={Boolean(errors.creditLimit)}
                className={errors.creditLimit ? 'input input-error' : 'input'}
                disabled={pending}
                id="supplier-creditLimit"
                inputMode="numeric"
                maxLength={21}
                placeholder="VD: 50.000.000"
                {...register('creditLimit')}
              />
              <span aria-hidden="true">₫</span>
            </div>
            <SupplierFieldError id="supplier-creditLimit" message={errors.creditLimit?.message} />
          </div>
          <div className="field col-span-full">
            <label htmlFor="supplier-address">Địa chỉ</label>
            <textarea
              aria-describedby={errors.address ? 'supplier-address-error' : undefined}
              aria-invalid={Boolean(errors.address)}
              className={errors.address ? 'input input-error' : 'input'}
              disabled={pending}
              id="supplier-address"
              maxLength={200}
              placeholder="Nhập địa chỉ nhà cung cấp"
              rows={2}
              {...register('address')}
            />
            <SupplierFieldError id="supplier-address" message={errors.address?.message} />
          </div>
        </div>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" disabled={pending} onClick={onClose} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" disabled={pending} type="submit">
            {!supplier && !pending ? <Plus aria-hidden="true" className="size-4" /> : null}
            {pending ? 'Đang lưu…' : supplier ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function ExchangeSuppliersPage() {
  const columns = useTableColumns({
    name: 'Tên nhà cung cấp',
    type: 'Loại',
    contact: 'Người liên hệ',
    phone: 'Số điện thoại',
    debt: 'Công nợ',
    limit: 'Hạn mức',
    actions: 'Chi tiết',
  });
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const canRead = user?.permissions.includes('suppliers.read');
  const canWrite = user?.permissions.includes('suppliers.write');
  const canExport = user?.permissions.includes('suppliers.export');
  const canChangeStatus = user?.permissions.includes('suppliers.status');
  const canPay = user?.permissions.includes('payments.write');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [debtOnly, setDebtOnly] = useState(false);
  const [dates, setDates] = useState(emptyDates);
  const [draftDates, setDraftDates] = useState(emptyDates);
  const [draftStatus, setDraftStatus] = useState(status);
  const [filterOpen, setFilterOpen] = useState(false);
  const [direction, setDirection] = useState<'asc' | 'desc'>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expandedId, setExpandedId] = useState<string>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editor, setEditor] = useState<{ supplier: RetailRecord | null }>();
  const confirmAction = useActionConfirmation();
  const [debtDialog, setDebtDialog] = useState<{
    supplier: RetailRecord;
    mode: 'ledger' | 'payment';
  }>();
  const query = {
    keyword: keyword.trim(),
    status,
    ...dates,
    sort: direction ? 'name' : undefined,
    direction,
  };
  const suppliers = useQuery({
    queryKey: ['suppliers', user?.businessId, query, page, pageSize],
    queryFn: () => listResource('suppliers', { ...query, page, limit: pageSize }),
    enabled: Boolean(canRead && !debtOnly),
  });
  const rows = debtOnly ? [] : (suppliers.data?.data ?? []);
  const allSelected =
    rows.length > 0 && rows.every((supplier) => selectedIds.includes(supplier.id));
  const hasDates = Boolean(dates.from || dates.to);

  const changePage = (next: number) => {
    setPage(next);
    setExpandedId(undefined);
    setSelectedIds([]);
  };

  const refreshSuppliers = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['suppliers'] }),
      client.invalidateQueries({ queryKey: ['lookup', 'suppliers'] }),
    ]);
  };

  const save = useMutation({
    meta: {
      successMessage: editor?.supplier ? 'Đã cập nhật nhà cung cấp.' : 'Đã thêm nhà cung cấp.',
    },
    mutationFn: (body: SupplierPayload) =>
      editor?.supplier
        ? updateResource('suppliers', editor.supplier.id, body)
        : createResource('suppliers', body),
    onSuccess: async () => {
      setEditor(undefined);
      await refreshSuppliers();
    },
  });
  const changeStatus = useMutation({
    mutationFn: (supplier: RetailRecord) =>
      updateResourceAction(`/suppliers/${supplier.id}/status`, {
        status: supplier.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE',
      }),
    onSuccess: async (_, supplier) => {
      notify(
        supplier.status === 'INACTIVE' ? 'Đã khôi phục nhà cung cấp.' : 'Đã xóa nhà cung cấp.',
      );
      changePage(1);
      await refreshSuppliers();
    },
  });
  const download = useMutation({
    mutationFn: async () => {
      const blob = await exportResource('suppliers', query);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'nha-cung-cap.csv';
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const openEditor = (supplier: RetailRecord | null) => {
    save.reset();
    setEditor({ supplier });
  };
  const SortIcon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ArrowUpDown;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhà cung cấp">
      <div className="ikiot-inner-page staffs-page">
        <div className={styles.header}>
          <nav aria-label="Đường dẫn" className="ikiot-breadcrumb">
            <a className="breadcrumb-home" href="/dashboard">
              Trang chủ
            </a>
            <ChevronRight aria-hidden="true" className="size-3.5 text-muted" />
            Giao dịch
            <ChevronRight aria-hidden="true" className="size-3.5 text-muted" />
            <strong aria-current="page" className="font-medium">
              Nhà cung cấp
            </strong>
          </nav>
          <div className="ikiot-page-heading">
            <div>
              <h1>Nhà cung cấp</h1>
              <p>Quản lý danh sách nhà cung cấp và theo dõi công nợ</p>
            </div>
          </div>
          {canExport || canWrite ? (
            <div className={`ikiot-heading-actions record-actions ${styles.headerActions}`}>
              {dataFileActionsEnabled && canExport ? (
                <button
                  className="btn whitespace-nowrap"
                  disabled={download.isPending || debtOnly}
                  onClick={() => download.mutate()}
                  type="button"
                >
                  <Download aria-hidden="true" className="size-4" />
                  Xuất file
                </button>
              ) : null}
              {canWrite ? (
                <button
                  className="btn btn-primary whitespace-nowrap"
                  onClick={() => openEditor(null)}
                  type="button"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Thêm nhà cung cấp
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {dataFileActionsEnabled && download.isError ? (
          <p className="error-block" role="alert">
            {download.error.message}
          </p>
        ) : null}
        {canRead ? (
          <>
            <TableToolbar columns={columns} filtersClassName={`staffs-filters ${styles.filters}`}>
              <label className="ikiot-search staffs-search">
                <Search aria-hidden="true" className="size-4" />
                <input
                  aria-label="Tìm nhà cung cấp"
                  maxLength={200}
                  onChange={(event) => {
                    setKeyword(event.target.value);
                    changePage(1);
                  }}
                  placeholder="Tìm tên, số điện thoại..."
                  value={keyword}
                />
              </label>
              <SearchFilter
                ariaLabel="Lọc nhà cung cấp theo công nợ"
                onChange={(value) => {
                  setDebtOnly(value === 'DEBT');
                  changePage(1);
                }}
                options={[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'DEBT', label: 'Có công nợ' },
                ]}
                triggerClassName="ikiot-filter staffs-filter"
                value={debtOnly ? 'DEBT' : 'ALL'}
              />
              <button
                aria-label="Bộ lọc nâng cao"
                aria-pressed={hasDates || status === 'INACTIVE'}
                className={`btn staffs-filter-button ${styles.filterButton}`}
                onClick={() => {
                  setDraftDates(dates);
                  setDraftStatus(status);
                  setFilterOpen(true);
                }}
                title="Bộ lọc nâng cao"
                type="button"
              >
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                Lọc nâng cao
              </button>
            </TableToolbar>
            {selectedIds.length || hasDates || status === 'INACTIVE' ? (
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
                {selectedIds.length ? (
                  <button className="btn" onClick={() => setSelectedIds([])} type="button">
                    Đã chọn {selectedIds.length} · Bỏ chọn
                  </button>
                ) : null}
                {hasDates ? (
                  <button
                    className="btn"
                    onClick={() => {
                      setDates(emptyDates);
                      changePage(1);
                    }}
                    type="button"
                  >
                    Xóa lọc ngày
                  </button>
                ) : null}
                {status === 'INACTIVE' ? (
                  <button
                    className="btn"
                    onClick={() => {
                      setStatus('ACTIVE');
                      changePage(1);
                    }}
                    type="button"
                  >
                    Ngừng hoạt động · Bỏ lọc
                  </button>
                ) : null}
              </div>
            ) : null}
            <section aria-label="Danh sách nhà cung cấp" className="ikiot-report-card staffs-card">
              <div className="ikiot-report-table-wrap staffs-table-wrap">
                <table className={`ikiot-report-table staffs-table ${styles.table}`}>
                  <thead>
                    <tr>
                      <th scope="col">
                        {rows.length ? (
                          <input
                            aria-label="Chọn tất cả nhà cung cấp trên trang"
                            checked={allSelected}
                            onChange={(event) =>
                              setSelectedIds(event.target.checked ? rows.map(({ id }) => id) : [])
                            }
                            ref={(input) => {
                              if (input) {
                                input.indeterminate = selectedIds.length > 0 && !allSelected;
                              }
                            }}
                            type="checkbox"
                          />
                        ) : null}
                      </th>
                      <th
                        {...columns.cell('name')}
                        aria-sort={
                          direction === 'asc'
                            ? 'ascending'
                            : direction === 'desc'
                              ? 'descending'
                              : 'none'
                        }
                        scope="col"
                      >
                        <button
                          className="inline-flex items-center gap-1.5 font-semibold"
                          onClick={() => {
                            setDirection(direction === 'asc' ? 'desc' : 'asc');
                            changePage(1);
                          }}
                          type="button"
                        >
                          Tên nhà cung cấp
                          <SortIcon aria-hidden="true" className="size-3.5 text-muted" />
                        </button>
                      </th>
                      <th {...columns.cell('type')} scope="col">
                        {columns.label('type')}
                      </th>
                      <th {...columns.cell('contact')} scope="col">
                        {columns.label('contact')}
                      </th>
                      <th {...columns.cell('phone')} scope="col">
                        {columns.label('phone')}
                      </th>
                      <th {...columns.cell('debt')} scope="col">
                        {columns.label('debt')}
                      </th>
                      <th {...columns.cell('limit')} scope="col">
                        {columns.label('limit')}
                      </th>
                      <th {...columns.cell('actions')} scope="col">
                        <span className="sr-only">Chi tiết</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((supplier) => {
                      const name = String(supplier.name ?? '—');
                      const phone = String(supplier.phone ?? '');
                      const email = String(supplier.email ?? '');
                      const contactName = String(supplier.contactName ?? '—');
                      const creditLimit = formatCreditLimit(supplier.creditLimit);
                      const currentDebt = formatSupplierDebt(supplier.currentDebt);
                      const hasDebt = Number(supplier.currentDebt ?? 0) > 0;
                      const expanded = supplier.id === expandedId;
                      const selected = selectedIds.includes(supplier.id);
                      const toggle = () => setExpandedId(expanded ? undefined : supplier.id);

                      return (
                        <Fragment key={supplier.id}>
                          <DetailTableRow
                            className={`staff-row-clickable ${expanded || selected ? 'is-expanded' : ''}`}
                            onOpen={toggle}
                          >
                            <td onClick={(event) => event.stopPropagation()}>
                              <input
                                aria-label={`Chọn ${name}`}
                                checked={selected}
                                onChange={(event) => {
                                  const checked = event.target.checked;

                                  setSelectedIds((ids) =>
                                    checked
                                      ? [...ids, supplier.id]
                                      : ids.filter((id) => id !== supplier.id),
                                  );
                                }}
                                type="checkbox"
                              />
                            </td>
                            <td {...columns.cell('name')}>
                              <strong>{name}</strong>
                            </td>
                            <td {...columns.cell('type')}>
                              <span className={styles.typeBadge}>Nhà cung cấp hàng</span>
                            </td>
                            <td {...columns.cell('contact')} className={styles.contactCell}>
                              {contactName}
                            </td>
                            <td {...columns.cell('phone')} className="tabular-nums">
                              {phone || '—'}
                            </td>
                            <td
                              {...columns.cell('debt')}
                              className={hasDebt ? styles.debtBalance : 'text-muted'}
                            >
                              {currentDebt}
                            </td>
                            <td {...columns.cell('limit')} className="tabular-nums">
                              {creditLimit}
                            </td>
                            <td {...columns.cell('actions')}>
                              <button
                                aria-controls={
                                  expanded ? `supplier-detail-${supplier.id}` : undefined
                                }
                                aria-expanded={expanded}
                                aria-label={`Chi tiết ${name}`}
                                className="grid size-7 place-items-center rounded-md text-muted hover:bg-item-hover"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggle();
                                }}
                                type="button"
                              >
                                <ChevronRight
                                  aria-hidden="true"
                                  className={`size-4 ${expanded ? 'rotate-90' : ''}`}
                                />
                              </button>
                            </td>
                          </DetailTableRow>
                          {expanded ? (
                            <tr className="staff-detail-row" id={`supplier-detail-${supplier.id}`}>
                              <td colSpan={columns.span(1)}>
                                <div className={styles.detail}>
                                  <dl className={styles.detailGrid}>
                                    <div>
                                      <dt>Tên nhà cung cấp</dt>
                                      <dd>{name}</dd>
                                    </div>
                                    <div>
                                      <dt>Người liên hệ</dt>
                                      <dd>{contactName}</dd>
                                    </div>
                                    <div>
                                      <dt>Số điện thoại</dt>
                                      <dd>
                                        {phone ? (
                                          <a href={`tel:${phone}`}>
                                            <Phone aria-hidden="true" />
                                            {phone}
                                          </a>
                                        ) : (
                                          '—'
                                        )}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt>Email</dt>
                                      <dd>
                                        {email ? (
                                          <a href={`mailto:${email}`}>
                                            <Mail aria-hidden="true" />
                                            {email}
                                          </a>
                                        ) : (
                                          '—'
                                        )}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt>Hạn mức tín dụng</dt>
                                      <dd className="tabular-nums">{creditLimit}</dd>
                                    </div>
                                    <div>
                                      <dt>Công nợ hiện tại</dt>
                                      <dd className={hasDebt ? styles.debtBalance : undefined}>
                                        {currentDebt}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt>Ngày tạo</dt>
                                      <dd>{createdDate(supplier.createdAt)}</dd>
                                    </div>
                                    <div className={styles.address}>
                                      <dt>Địa chỉ</dt>
                                      <dd>
                                        {supplier.address ? (
                                          <span>
                                            <MapPin aria-hidden="true" />
                                            {String(supplier.address)}
                                          </span>
                                        ) : (
                                          '—'
                                        )}
                                      </dd>
                                    </div>
                                  </dl>
                                  <div className={styles.detailActions}>
                                    {canChangeStatus ? (
                                      <button
                                        className={
                                          supplier.status === 'INACTIVE' ? 'btn' : 'btn btn-danger'
                                        }
                                        onClick={() => {
                                          const restoring = supplier.status === 'INACTIVE';

                                          confirmAction({
                                            title: restoring
                                              ? 'Khôi phục nhà cung cấp?'
                                              : 'Xóa nhà cung cấp?',
                                            description: restoring
                                              ? `“${String(supplier.name ?? supplier.code)}” sẽ hoạt động trở lại.`
                                              : `“${String(supplier.name ?? supplier.code)}” sẽ chuyển sang trạng thái ngừng hoạt động.`,
                                            tone: restoring ? 'primary' : 'danger',
                                            confirmLabel: restoring ? 'Khôi phục' : 'Xác nhận xóa',
                                            onConfirm: () => changeStatus.mutateAsync(supplier),
                                          });
                                        }}
                                        type="button"
                                      >
                                        {supplier.status === 'INACTIVE' ? (
                                          'Khôi phục'
                                        ) : (
                                          <>
                                            <Trash2 aria-hidden="true" className="size-4" />
                                            Xóa
                                          </>
                                        )}
                                      </button>
                                    ) : null}
                                    <div className="ml-auto flex flex-wrap gap-2">
                                      <button
                                        className="btn whitespace-nowrap"
                                        onClick={() => setDebtDialog({ supplier, mode: 'ledger' })}
                                        type="button"
                                      >
                                        <BookOpen aria-hidden="true" className="size-4" />
                                        Sổ công nợ
                                      </button>
                                      {canPay && hasDebt ? (
                                        <button
                                          className={`btn whitespace-nowrap ${styles.debtPayButton}`}
                                          onClick={() =>
                                            setDebtDialog({ supplier, mode: 'payment' })
                                          }
                                          type="button"
                                        >
                                          <CreditCard aria-hidden="true" className="size-4" />
                                          Thanh toán
                                        </button>
                                      ) : null}
                                      {canWrite ? (
                                        <button
                                          className="btn btn-primary whitespace-nowrap"
                                          onClick={() => openEditor(supplier)}
                                          type="button"
                                        >
                                          <Pencil aria-hidden="true" className="size-4" />
                                          Chỉnh sửa
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {debtOnly ? (
                <p className="empty-state" role="status">
                  Hệ thống chưa có dữ liệu công nợ để lọc nhà cung cấp.
                </p>
              ) : null}
              {!debtOnly && suppliers.isPending ? (
                <p className="empty-state" role="status">
                  Đang tải nhà cung cấp…
                </p>
              ) : null}
              {!debtOnly && suppliers.isError ? (
                <p className="error-block" role="alert">
                  {suppliers.error.message}
                </p>
              ) : null}
              {!debtOnly && suppliers.isSuccess && !rows.length ? (
                <p className="empty-state">
                  {keyword.trim() || hasDates
                    ? 'Không tìm thấy nhà cung cấp phù hợp.'
                    : 'Chưa có nhà cung cấp ở trạng thái này.'}
                </p>
              ) : null}
            </section>
            {!debtOnly ? (
              <PaginationFooter
                isLoading={suppliers.isFetching}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  changePage(1);
                }}
                page={page}
                pageSize={pageSize}
                setPage={changePage}
                showRange
                total={suppliers.data?.meta.total ?? 0}
                totalLabel="nhà cung cấp"
                totalPages={suppliers.data?.meta.totalPages ?? 1}
              />
            ) : null}
          </>
        ) : (
          <p className="empty-state">Bạn chưa có quyền xem danh sách nhà cung cấp.</p>
        )}
      </div>

      {editor ? (
        <SupplierEditor
          error={save.error?.message}
          onClose={() => {
            if (!save.isPending) {
              setEditor(undefined);
            }
          }}
          onSave={(body) => save.mutate(body)}
          pending={save.isPending}
          supplier={editor.supplier}
        />
      ) : null}
      <Modal onClose={() => setFilterOpen(false)} open={filterOpen} title="Bộ lọc nâng cao">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setDates(draftDates);
            setStatus(draftStatus);
            changePage(1);
            setFilterOpen(false);
          }}
        >
          <div className="form-grid">
            <div className="field col-span-full">
              <span className="text-sm font-medium">Trạng thái</span>
              <SearchFilter
                ariaLabel="Trạng thái nhà cung cấp"
                onChange={setDraftStatus}
                options={supplierStatuses}
                triggerClassName="ikiot-filter w-full"
                value={draftStatus}
              />
            </div>
            <div className="field">
              <label htmlFor="supplier-from">Từ ngày</label>
              <input
                className="input"
                id="supplier-from"
                max={draftDates.to || undefined}
                onChange={(event) => setDraftDates({ ...draftDates, from: event.target.value })}
                type="date"
                value={draftDates.from}
              />
            </div>
            <div className="field">
              <label htmlFor="supplier-to">Đến ngày</label>
              <input
                className="input"
                id="supplier-to"
                min={draftDates.from || undefined}
                onChange={(event) => setDraftDates({ ...draftDates, to: event.target.value })}
                type="date"
                value={draftDates.to}
              />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn" onClick={() => setFilterOpen(false)} type="button">
              Hủy
            </button>
            <button className="btn btn-primary" type="submit">
              Áp dụng
            </button>
          </div>
        </form>
      </Modal>
      {debtDialog ? (
        <SupplierDebtDialog
          key={`${debtDialog.mode}-${debtDialog.supplier.id}`}
          mode={debtDialog.mode}
          onClose={() => setDebtDialog(undefined)}
          onPaid={async () => {
            await Promise.all([
              refreshSuppliers(),
              client.invalidateQueries({ queryKey: ['supplier-ledger'] }),
              client.invalidateQueries({ queryKey: ['cashbook'] }),
            ]);
            setDebtDialog(undefined);
            notify('Thanh toán công nợ thành công.');
          }}
          supplier={debtDialog.supplier}
        />
      ) : null}
    </ProtectedAuthShell>
  );
}
