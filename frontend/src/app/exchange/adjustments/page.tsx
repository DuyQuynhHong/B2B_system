'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CalendarDays,
  ChevronRight,
  Plus,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { Fragment, useDeferredValue, useEffect, useState } from 'react';

import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  resourcePath,
  updateResource,
} from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

import {
  adjustmentResource,
  dateLabel,
  listLocations,
  locationOption,
  locationTypeLabel,
  type Adjustment,
  type AdjustmentAction,
  type AdjustmentDetail,
  type AdjustmentDraft,
  type AdjustmentUpdate,
} from './adjustment-data';
import { AdjustmentBadge, AdjustmentDelta, AdjustmentDetails } from './adjustment-details';
import { AdjustmentForm } from './adjustment-form';
import styles from './adjustments.module.css';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

const statusOptions = [
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'POSTED', label: 'Đã hoàn tất' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: '', label: 'Tất cả' },
];
const actionMessages = {
  approve: 'Tồn kho đã được điều chỉnh thành công.',
  post: 'Tồn kho đã được điều chỉnh thành công.',
  cancel: 'Đã hủy phiếu kiểm kê.',
};

type SortField = 'createdAt' | 'totalDifference';

interface AdjustedPlace {
  id: string;
  name: string;
  type: Adjustment['locationType'];
}

export default function StockAdjustmentsPage() {
  const workspaceFilters = useWorkspaceLocationFilters();
  const columns = useTableColumns({
    code: 'Mã phiếu',
    location: 'Kho / Chi nhánh',
    products: 'Số mặt hàng',
    totalDifference: 'Tổng thay đổi SL',
    createdAt: 'Ngày tạo',
    status: 'Trạng thái',
  });
  const client = useQueryClient();
  const session = useAuthStore((state) => state.session);
  const permissions = session?.user.permissions ?? [];
  const businessId = session?.user.businessId;
  const branchId = session?.user.branchId;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [location, setLocation] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortField>('createdAt');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const term = useDeferredValue(keyword.trim().replace(/^#/, ''));
  const invalidRange = Boolean(from && to && from > to);
  const [locationType, locationId] = location.split(':');
  const filters = {
    page,
    limit,
    keyword: term,
    status: status === 'PENDING' ? undefined : status,
    statusGroup: status === 'PENDING' ? status : undefined,
    locationWarehouseId:
      workspaceFilters.warehouseId ??
      (!workspaceFilters.branchId && locationType === 'warehouse' ? locationId : undefined),
    locationBranchId:
      workspaceFilters.branchId ??
      (!workspaceFilters.warehouseId && locationType === 'branch' ? locationId : undefined),
    from: invalidRange ? '' : from,
    to: invalidRange ? '' : to,
    sort,
    direction,
  };
  const list = useQuery({
    queryKey: [adjustmentResource, businessId, branchId, filters],
    queryFn: () => listResource(adjustmentResource, filters),
    enabled: Boolean(businessId && !invalidRange),
  });
  const adjustedPlaces = useQuery({
    queryKey: [adjustmentResource, 'locations', businessId, branchId],
    queryFn: () => getResource<AdjustedPlace[]>(`/${adjustmentResource}/locations`),
    enabled: Boolean(businessId),
  });

  useEffect(() => {
    if (
      location &&
      adjustedPlaces.data &&
      !adjustedPlaces.data.some((place) => `${place.type}:${place.id}` === location)
    ) {
      setLocation('');
      setPage(1);
      setChecked([]);
      setExpanded(null);
    }
  }, [adjustedPlaces.data, location]);
  const locations = useQuery({
    queryKey: ['stock-adjustment-active-warehouses', businessId, branchId],
    queryFn: () => listLocations('warehouses', 'ACTIVE'),
    enabled: Boolean(open && businessId && permissions.includes('warehouses.read')),
  });
  const branches = useQuery({
    queryKey: ['stock-adjustment-active-branches', businessId, branchId],
    queryFn: () => listLocations('branches', 'ACTIVE'),
    enabled: Boolean(open && businessId && permissions.includes('branches.read')),
  });
  const records = (list.data?.data ?? []) as Adjustment[];
  const current = records.find((record) => record.id === expanded);
  const detailKey = ['stock-adjustment-detail', businessId, expanded] as const;
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: () => getResource<AdjustmentDetail>(resourcePath(adjustmentResource, expanded!)),
    enabled: Boolean(businessId && current),
    refetchOnWindowFocus: false,
  });
  const create = useMutation({
    mutationFn: (draft: AdjustmentDraft) => createResource(adjustmentResource, draft),
    onSuccess: async (record) => {
      setOpen(false);
      setKeyword('');
      setStatus('');
      setLocation('');
      setFrom('');
      setTo('');
      setSort('createdAt');
      setDirection('desc');
      changePage(1);
      setExpanded(record.id);
      notify('Đã tạo phiếu kiểm kê.');
      await client.invalidateQueries({ queryKey: [adjustmentResource] });
    },
  });
  const action = useMutation({
    mutationFn: ({ id, name, version }: { id: string; name: AdjustmentAction; version: number }) =>
      postResourceAction(
        `${resourcePath(adjustmentResource, id)}/${name}`,
        name === 'approve' ? { version } : {},
      ),
    onSuccess: async (_response, { id, name }) => {
      notify(actionMessages[name]);
      await Promise.all([
        client.invalidateQueries({ queryKey: [adjustmentResource] }),
        client.invalidateQueries({ queryKey: ['stock-adjustment-detail', businessId, id] }),
        ...(name === 'approve' || name === 'post'
          ? [
              client.invalidateQueries({ queryKey: ['inventory'] }),
              client.invalidateQueries({ queryKey: ['products'] }),
              client.invalidateQueries({ queryKey: ['combos'] }),
              client.invalidateQueries({ queryKey: ['stock-adjustment-inventory'] }),
            ]
          : []),
      ]);
    },
  });
  const confirmAction = useActionConfirmation();
  const save = useMutation({
    mutationFn: ({ id, update }: { id: string; update: AdjustmentUpdate; removedCount: number }) =>
      updateResource(adjustmentResource, id, update),
    onSuccess: async (_response, { id, removedCount }) => {
      notify(removedCount ? 'Đã lưu phiếu kiểm kê và xóa dòng hàng.' : 'Đã lưu chi tiết kiểm kê.');
      await Promise.all([
        client.invalidateQueries({ queryKey: [adjustmentResource] }),
        client.invalidateQueries({ queryKey: ['stock-adjustment-detail', businessId, id] }),
      ]);
    },
  });
  const locationOptions = [
    { value: '', label: 'Tất cả địa điểm' },
    ...(adjustedPlaces.data ?? []).map((place) => locationOption(place, place.type)),
  ];

  function changePage(next: number) {
    setPage(next);
    setChecked([]);
    setExpanded(null);
  }

  function toggleSort(field: SortField) {
    setDirection(sort === field && direction === 'desc' ? 'asc' : 'desc');
    setSort(field);
    changePage(1);
  }

  function toggleDetail(id: string) {
    if (action.isPending || save.isPending) {
      return;
    }

    action.reset();
    save.reset();
    setExpanded((value) => (value === id ? null : id));
  }

  const selectedAll = records.length > 0 && records.every((row) => checked.includes(row.id));

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Điều chỉnh tồn kho">
      <div className={styles.page}>
        <header className={styles.heading}>
          <div>
            <nav aria-label="Đường dẫn" className={styles.breadcrumb}>
              <Link href={appRoutes.dashboard}>Trang chủ</Link>
              <ChevronRight aria-hidden="true" />
              <span>Giao dịch</span>
              <ChevronRight aria-hidden="true" />
              <span aria-current="page">Điều chỉnh tồn kho</span>
            </nav>
            <h1>Điều chỉnh tồn kho</h1>
          </div>
          {permissions.includes('stock-adjustments.write') ? (
            <button
              className={styles.primary}
              onClick={() => {
                create.reset();
                setOpen(true);
              }}
              type="button"
            >
              <Plus aria-hidden="true" size={16} /> Tạo điều chỉnh
            </button>
          ) : null}
        </header>
        <TableToolbar columns={columns} filtersClassName={styles.filters}>
          <label className={styles.search}>
            <Search aria-hidden="true" size={16} />
            <input
              aria-label="Tìm theo kho hoặc mã phiếu"
              maxLength={200}
              onChange={(event) => {
                setKeyword(event.target.value);
                changePage(1);
              }}
              placeholder="Tìm theo kho, mã phiếu..."
              type="search"
              value={keyword}
            />
          </label>
          <SearchFilter
            ariaLabel="Trạng thái"
            onChange={(value) => {
              setStatus(value);
              changePage(1);
            }}
            options={statusOptions}
            value={status}
          />
          <SearchFilter
            ariaLabel="Kho / Chi nhánh"
            onChange={(value) => {
              setLocation(value);
              changePage(1);
            }}
            options={locationOptions}
            value={location}
          />
          <button
            aria-expanded={showFilters}
            aria-label="Lọc theo ngày tạo"
            className={styles.secondary}
            onClick={() => setShowFilters((value) => !value)}
            type="button"
          >
            <CalendarDays aria-hidden="true" size={16} /> Ngày tạo
          </button>
        </TableToolbar>
        {adjustedPlaces.isError ? (
          <p className={styles.error} role="alert">
            Không tải được danh sách địa điểm có phiếu điều chỉnh. {adjustedPlaces.error.message}
          </p>
        ) : null}
        {showFilters ? (
          <div className={styles.dateFilters}>
            <label className={styles.field}>
              <span>Từ ngày</span>
              <input
                className="input"
                onChange={(event) => {
                  setFrom(event.target.value);
                  changePage(1);
                }}
                type="date"
                value={from}
              />
            </label>
            <label className={styles.field}>
              <span>Đến ngày</span>
              <input
                className="input"
                onChange={(event) => {
                  setTo(event.target.value);
                  changePage(1);
                }}
                type="date"
                value={to}
              />
            </label>
            <button
              className={styles.secondary}
              onClick={() => {
                setFrom('');
                setTo('');
                changePage(1);
              }}
              type="button"
            >
              Xóa lọc ngày
            </button>
            {invalidRange ? (
              <p className={styles.error} role="alert">
                Ngày kết thúc phải từ ngày bắt đầu trở đi.
              </p>
            ) : null}
          </div>
        ) : null}
        <div className={styles.tableWrap}>
          <table className={styles.listTable}>
            <thead>
              <tr>
                <th scope="col">
                  <input
                    aria-label="Chọn tất cả phiếu trên trang"
                    checked={selectedAll}
                    disabled={!records.length}
                    onChange={(event) =>
                      setChecked(event.target.checked ? records.map((row) => row.id) : [])
                    }
                    type="checkbox"
                  />
                </th>
                <th {...columns.cell('code')} scope="col">
                  {columns.label('code')}
                </th>
                <th {...columns.cell('location')} scope="col">
                  {columns.label('location')}
                </th>
                <th {...columns.cell('products')} scope="col">
                  {columns.label('products')}
                </th>
                {(['totalDifference', 'createdAt'] as const).map((field) => {
                  const Icon =
                    sort === field ? (direction === 'asc' ? ArrowUp : ArrowDown) : ArrowDownUp;

                  return (
                    <th
                      {...columns.cell(field)}
                      aria-sort={
                        sort === field
                          ? direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                      key={field}
                      scope="col"
                    >
                      <button
                        className={styles.sort}
                        onClick={() => toggleSort(field)}
                        type="button"
                      >
                        {field === 'totalDifference' ? 'Tổng thay đổi SL' : 'Ngày tạo'}{' '}
                        <Icon aria-hidden="true" size={12} />
                      </button>
                    </th>
                  );
                })}
                <th {...columns.cell('status')} scope="col">
                  {columns.label('status')}
                </th>
                <th scope="col">
                  <span className="sr-only">Chi tiết</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => {
                const isExpanded = expanded === record.id;

                return (
                  <Fragment key={record.id}>
                    <DetailTableRow
                      className={styles.record}
                      data-expanded={isExpanded}
                      onOpen={() => toggleDetail(record.id)}
                    >
                      <td onClick={(event) => event.stopPropagation()}>
                        <input
                          aria-label={`Chọn phiếu ${record.code}`}
                          checked={checked.includes(record.id)}
                          onChange={(event) => {
                            const selected = event.target.checked;

                            setChecked((items) =>
                              selected
                                ? [...items, record.id]
                                : items.filter((item) => item !== record.id),
                            );
                          }}
                          type="checkbox"
                        />
                      </td>
                      <td {...columns.cell('code')} className={styles.code}>
                        #{record.code}
                      </td>
                      <td {...columns.cell('location')}>
                        <strong>{record.locationName ?? '—'}</strong>
                        <small>{locationTypeLabel(record.locationType)}</small>
                      </td>
                      <td {...columns.cell('products')}>{record.itemCount} mặt hàng</td>
                      <td {...columns.cell('totalDifference')}>
                        <AdjustmentDelta value={record.totalDifference} />
                      </td>
                      <td {...columns.cell('createdAt')} className={styles.muted}>
                        {dateLabel(record.createdAt)}
                      </td>
                      <td {...columns.cell('status')}>
                        <AdjustmentBadge status={record.status} />
                      </td>
                      <td>
                        <button
                          aria-expanded={isExpanded}
                          aria-label={
                            isExpanded
                              ? `Đóng chi tiết phiếu ${record.code}`
                              : `Xem chi tiết phiếu ${record.code}`
                          }
                          className={styles.rowToggle}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleDetail(record.id);
                          }}
                          type="button"
                        >
                          {isExpanded ? <span>Đang xem</span> : null}
                          <ChevronRight aria-hidden="true" size={15} />
                        </button>
                      </td>
                    </DetailTableRow>
                    {isExpanded ? (
                      <tr>
                        <td className={styles.detailCell} colSpan={columns.span(2)}>
                          <AdjustmentDetails
                            actionError={
                              (action.variables?.id === record.id
                                ? action.error?.message
                                : undefined) ??
                              (save.variables?.id === record.id ? save.error?.message : undefined)
                            }
                            detail={detail.data}
                            detailError={detail.error?.message}
                            onAction={(name) => {
                              if (detail.data) {
                                save.reset();
                                action.mutate({
                                  id: record.id,
                                  name,
                                  version: detail.data.version,
                                });
                              }
                            }}
                            onSave={(update) => {
                              action.reset();
                              const removedCount =
                                detail.data?.items.filter(
                                  (item) =>
                                    !update.items.some((next) => next.productId === item.productId),
                                ).length ?? 0;
                              const input = { id: record.id, update, removedCount };

                              if (removedCount) {
                                confirmAction({
                                  title: 'Xóa dòng hàng khỏi phiếu kiểm kê?',
                                  description: `Khi lưu, ${removedCount} dòng hàng sẽ bị xóa khỏi phiếu kiểm kê.`,
                                  confirmLabel: 'Lưu và xóa dòng',
                                  onConfirm: () => save.mutateAsync(input),
                                });

                                return;
                              }

                              save.mutate(input);
                            }}
                            pending={action.isPending || save.isPending}
                            permissions={permissions}
                            record={record}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
              {!records.length ? (
                <tr>
                  <td className={styles.empty} colSpan={columns.span(2)}>
                    {list.isError ? (
                      <p className={styles.error} role="alert">
                        {list.error.message}
                      </p>
                    ) : invalidRange ? (
                      'Hãy kiểm tra khoảng ngày lọc.'
                    ) : list.isPending ? (
                      'Đang tải phiếu…'
                    ) : (
                      'Không tìm thấy phiếu điều chỉnh.'
                    )}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <PaginationFooter
          className={styles.pagination}
          isLoading={list.isFetching}
          onPageSizeChange={(value) => {
            setLimit(value);
            changePage(1);
          }}
          page={page}
          pageSize={limit}
          setPage={changePage}
          showRange
          total={list.data?.meta.total ?? 0}
          totalLabel="phiếu"
          totalPages={list.data?.meta.totalPages ?? 1}
        />
      </div>
      {open ? (
        <AdjustmentForm
          branches={branches.data ?? []}
          error={create.error?.message ?? locations.error?.message}
          locations={locations.data ?? []}
          onClose={() => setOpen(false)}
          onSubmit={(draft) => create.mutate(draft)}
          pending={create.isPending}
        />
      ) : null}
    </ProtectedAuthShell>
  );
}
