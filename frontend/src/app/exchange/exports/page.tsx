'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { RequiredMark } from '@/components/ui/required-mark';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownUp, ArrowLeftRight, CalendarDays, ChevronDown, Plus, Search } from 'lucide-react';
import { Fragment, useDeferredValue, useState } from 'react';

import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  updateResource,
} from '@/features/workspace/retail.api';

import {
  kindText,
  statusText,
  transferDate,
  TransferDetailPanel,
  TransferStatusBadge,
  type Transfer,
  type TransferAction,
  type TransferDetail,
  type TransferEdit,
} from './transfer-detail';
import {
  locationKind,
  locationOptions,
  quantityText,
  TransferForm,
  type TransferDraft,
  type TransferLocation,
} from './transfer-form';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

const actionText: Record<TransferAction, string> = {
  open: 'Mở phiếu',
  send: 'Xuất hàng',
  receive: 'Xác nhận đã nhận hàng',
  cancel: 'Hủy yêu cầu',
};

export default function StockTransfersPage() {
  const workspaceFilters = useWorkspaceLocationFilters();
  const columns = useTableColumns({
    type: 'Loại',
    code: 'Mã yêu cầu',
    source: 'Nơi gửi',
    destination: 'Nơi nhận',
    products: 'Số mặt hàng',
    quantity: 'Tổng SL',
    requester: 'Người yêu cầu',
    phone: 'SĐT người yêu cầu',
    createdAt: 'Ngày tạo',
    status: 'Trạng thái',
  });
  const client = useQueryClient();
  const confirm = useActionConfirmation();
  const user = useAuthStore((state) => state.session?.user);
  const scope = [user?.businessId, user?.id, user?.branchId].join('/');
  const permission = (action: string) => user?.permissions.includes('stock-transfers.' + action);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [returnId, setReturnId] = useState<string | null>(null);
  const [returnNote, setReturnNote] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [showDates, setShowDates] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sort, setSort] = useState<'createdAt' | 'totalQuantity'>('createdAt');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const term = useDeferredValue(keyword.trim());
  const invalidRange = Boolean(from && to && from > to);

  const locations = useQuery({
    queryKey: ['stock-transfer-locations', scope],
    queryFn: () => getResource<TransferLocation[]>('/stock-transfers/locations'),
    enabled: Boolean(permission('read')),
  });
  const currentLocation = locations.data?.find((location) =>
    workspaceFilters.branchId
      ? location.type === 'branch' &&
        (location.branchId ?? location.id) === workspaceFilters.branchId
      : location.id === workspaceFilters.warehouseId,
  );
  const list = useQuery({
    queryKey: [
      'stock-transfers',
      scope,
      workspaceFilters,
      term,
      status,
      kind,
      source,
      target,
      from,
      to,
      page,
      limit,
      sort,
      direction,
    ],
    queryFn: () =>
      listResource('stock-transfers', {
        ...workspaceFilters,
        keyword: term || undefined,
        status: status || undefined,
        kind: kind || undefined,
        sourceWarehouseId: source || undefined,
        targetWarehouseId: target || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        limit,
        sort,
        direction,
      }),
    enabled: Boolean(permission('read') && !invalidRange),
  });
  const detail = useQuery({
    queryKey: ['stock-transfer-detail', scope, expanded],
    queryFn: () => getResource<TransferDetail>('/stock-transfers/' + encodeURIComponent(expanded!)),
    enabled: Boolean(
      list.data?.data.some((record) => record.id === expanded) && permission('read'),
    ),
  });

  async function refreshStock() {
    await Promise.all(
      [
        'stock-transfers',
        'stock-transfer-detail',
        'stock-transfer-source',
        'inventory',
        'products',
        'combos',
        'pos-products',
        'stock-adjustment-inventory',
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  }

  function resetFilters() {
    setStatus('');
    setKind('');
    setKeyword('');
    setSource('');
    setTarget('');
    setFrom('');
    setTo('');
    setSort('createdAt');
    setDirection('desc');
    setPage(1);
  }

  const create = useMutation({
    mutationFn: (draft: TransferDraft) => createResource('stock-transfers', draft),
    onSuccess: async (record, draft) => {
      setOpen(false);
      resetFilters();
      setExpanded(record.id);
      await client.invalidateQueries({ queryKey: ['stock-transfers'] });
      notify(
        draft.kind === 'INBOUND' ? 'Đã tạo yêu cầu nhận hàng.' : 'Đã tạo yêu cầu chuyển hàng.',
      );
    },
  });
  const action = useMutation({
    meta: { successMessage: 'Đã cập nhật phiếu chuyển kho.' },
    mutationFn: ({ id, name, restock }: { id: string; name: TransferAction; restock?: boolean }) =>
      postResourceAction(
        '/stock-transfers/' + encodeURIComponent(id) + '/' + name,
        restock ? { restock } : {},
      ),
    onSuccess: refreshStock,
  });
  const update = useMutation({
    meta: { successMessage: 'Đã lưu phiếu chuyển kho.' },
    mutationFn: ({ id, draft }: { id: string; draft: TransferEdit }) =>
      updateResource('stock-transfers', id, draft),
    onSuccess: refreshStock,
  });
  const returnTransfer = useMutation({
    meta: { successMessage: 'Đã tạo phiếu trả kho và chuyển sang đang vận chuyển.' },
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      postResourceAction<{ id: string }>('/stock-transfers/' + encodeURIComponent(id) + '/return', {
        note,
      }),
    onSuccess: async (record) => {
      setReturnId(null);
      resetFilters();
      setExpanded(record.id);
      await refreshStock();
    },
  });
  const records = (list.data?.data ?? []) as Transfer[];

  function applyFilter(set: (value: string) => void, value: string) {
    set(value);
    setPage(1);
    setExpanded(null);
  }

  function changeSort(field: typeof sort) {
    setDirection(sort === field && direction === 'desc' ? 'asc' : 'desc');
    setSort(field);
    setPage(1);
  }

  function runAction(record: Transfer, name: TransferAction) {
    if (name === 'open') {
      action.mutate({ id: record.id, name });

      return;
    }

    const restock = name === 'cancel' && record.status === 'IN_TRANSIT';
    const descriptions = {
      send: 'Tồn khả dụng ở nơi gửi sẽ giảm khi xuất hàng.',
      receive: 'Phiếu sẽ chuyển sang Đã nhận hàng và tồn kho tại nơi nhận sẽ được cập nhật.',
      cancel: restock
        ? 'Xác nhận hàng đã quay về nơi gửi để hủy phiếu và cộng lại tồn tại đó.'
        : 'Phiếu sẽ chuyển sang trạng thái đã hủy.',
    };

    confirm({
      title: name === 'cancel' ? 'Xác nhận hủy yêu cầu' : actionText[name] + '?',
      description: descriptions[name],
      confirmLabel: actionText[name],
      onConfirm: () => action.mutateAsync({ id: record.id, name, restock }),
    });
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Chuyển kho">
      <div className="page">
        <CatalogListHeading
          scoped
          section="Giao dịch"
          title="Chuyển kho"
          actions={
            permission('write') ? (
              <button
                className="btn btn-primary"
                disabled={!locations.isSuccess}
                onClick={() => {
                  create.reset();
                  setOpen(true);
                }}
                type="button"
              >
                <Plus aria-hidden="true" className="size-4" /> Tạo yêu cầu chuyển kho
              </button>
            ) : null
          }
        />
        <TableToolbar columns={columns}>
          <label className="module-search min-w-0">
            <Search aria-hidden="true" className="size-4 shrink-0" />
            <input
              aria-label="Tìm phiếu chuyển"
              onChange={(event) => applyFilter(setKeyword, event.target.value)}
              placeholder="Tìm theo kho, chi nhánh, mã phiếu"
              value={keyword}
            />
          </label>
          <SearchFilter
            ariaLabel="Loại phiếu"
            onChange={(value) => applyFilter(setKind, value)}
            options={[
              { value: '', label: 'Tất cả loại phiếu' },
              { value: 'ISSUE', label: kindText.OUTBOUND },
              { value: 'RETURN', label: kindText.RETURN },
            ]}
            value={kind}
          />
          <SearchFilter
            ariaLabel="Trạng thái"
            onChange={(value) => applyFilter(setStatus, value)}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              ...Object.entries(statusText).map(([value, label]) => ({ value, label })),
            ]}
            value={status}
          />
          <SearchFilter
            ariaLabel="Lọc nơi gửi"
            onChange={(value) => applyFilter(setSource, value)}
            options={locationOptions(locations.data ?? [], 'Tất cả nơi gửi')}
            value={source}
          />
          <SearchFilter
            ariaLabel="Lọc nơi nhận"
            onChange={(value) => applyFilter(setTarget, value)}
            options={locationOptions(locations.data ?? [], 'Tất cả nơi nhận')}
            value={target}
          />
          <button
            aria-expanded={showDates}
            aria-label="Lọc ngày tạo"
            className="btn"
            onClick={() => setShowDates(!showDates)}
            type="button"
          >
            <CalendarDays aria-hidden="true" className="size-4" /> Ngày tạo
          </button>
        </TableToolbar>
        {showDates ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="field">
              Từ ngày
              <input
                className="input"
                onChange={(event) => applyFilter(setFrom, event.target.value)}
                type="date"
                value={from}
              />
            </label>
            <label className="field">
              Đến ngày
              <input
                className="input"
                onChange={(event) => applyFilter(setTo, event.target.value)}
                type="date"
                value={to}
              />
            </label>
            <button className="btn" onClick={resetFilters} type="button">
              Xóa bộ lọc
            </button>
          </div>
        ) : null}
        {invalidRange ? (
          <p className="error-block" role="alert">
            Ngày bắt đầu cần trước hoặc trùng ngày kết thúc.
          </p>
        ) : null}
        {list.isError || locations.isError || action.isError || update.isError ? (
          <p className="error-block" role="alert">
            {list.error?.message ??
              locations.error?.message ??
              action.error?.message ??
              update.error?.message}
          </p>
        ) : null}
        {user && !permission('read') ? (
          <p className="error-block">Bạn chưa có quyền xem phiếu chuyển kho.</p>
        ) : null}
        <section aria-label="Danh sách phiếu chuyển kho" className="card module-card min-w-0">
          <div className="table-scroll @container relative">
            <table className="data-table w-full min-w-[58rem]">
              <thead>
                <tr>
                  <th {...columns.cell('type')}>{columns.label('type')}</th>
                  <th {...columns.cell('code')}>{columns.label('code')}</th>
                  <th {...columns.cell('source')}>{columns.label('source')}</th>
                  <th {...columns.cell('destination')}>{columns.label('destination')}</th>
                  <th {...columns.cell('products')}>{columns.label('products')}</th>
                  <th {...columns.cell('quantity')}>
                    <button
                      className="inline-flex items-center gap-1"
                      onClick={() => changeSort('totalQuantity')}
                      type="button"
                    >
                      Tổng SL <ArrowDownUp aria-hidden="true" className="size-3" />
                    </button>
                  </th>
                  <th {...columns.cell('requester')}>{columns.label('requester')}</th>
                  <th {...columns.cell('phone')}>{columns.label('phone')}</th>
                  <th {...columns.cell('createdAt')}>
                    <button
                      className="inline-flex items-center gap-1"
                      onClick={() => changeSort('createdAt')}
                      type="button"
                    >
                      Ngày tạo <ArrowDownUp aria-hidden="true" className="size-3" />
                    </button>
                  </th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                  <th aria-label="Chi tiết" />
                </tr>
              </thead>
              <tbody>
                {records.map((record) => {
                  const shown = expanded === record.id;
                  const toggle = () => {
                    update.reset();
                    setExpanded(shown ? null : record.id);
                  };

                  return (
                    <Fragment key={record.id}>
                      <DetailTableRow
                        className={`whitespace-nowrap *:max-w-none *:min-w-0 *:align-middle ${shown ? 'bg-surface-hover' : ''}`}
                        onOpen={toggle}
                      >
                        <td {...columns.cell('type')}>
                          <span className="inline-flex rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium whitespace-nowrap text-amber-800 dark:text-amber-300">
                            {kindText[record.kind ?? 'OUTBOUND']}
                          </span>
                        </td>
                        <td {...columns.cell('code')}>
                          <button
                            className="text-left font-medium hover:underline"
                            onClick={toggle}
                            type="button"
                          >
                            {String(record.code)}
                          </button>
                        </td>
                        <td {...columns.cell('source')}>
                          {record.source?.name ?? '—'}
                          {record.source ? (
                            <small className="ml-1.5 text-muted">
                              ({locationKind(record.source)})
                            </small>
                          ) : null}
                        </td>
                        <td {...columns.cell('destination')}>
                          {record.target?.name ?? '—'}
                          {record.target ? (
                            <small className="ml-1.5 text-muted">
                              ({locationKind(record.target)})
                            </small>
                          ) : null}
                        </td>
                        <td {...columns.cell('products')} className="tabular-nums">
                          {record.itemCount}
                        </td>
                        <td {...columns.cell('quantity')} className="tabular-nums">
                          {quantityText(record.totalQuantity)}
                        </td>
                        <td {...columns.cell('requester')}>{record.creator?.fullName ?? '—'}</td>
                        <td {...columns.cell('phone')} className="text-muted">
                          {record.creator?.phone ?? '—'}
                        </td>
                        <td {...columns.cell('createdAt')}>{transferDate(record.createdAt)}</td>
                        <td {...columns.cell('status')}>
                          <TransferStatusBadge status={record.status} />
                          {record.note ? (
                            <small className="ml-2 text-muted">Có ghi chú</small>
                          ) : null}
                        </td>
                        <td>
                          <button
                            aria-expanded={shown}
                            aria-label={'Chi tiết ' + String(record.code)}
                            className="btn"
                            onClick={toggle}
                            type="button"
                          >
                            <ChevronDown
                              aria-hidden="true"
                              className={'size-4' + (shown ? ' rotate-180' : '')}
                            />
                          </button>
                        </td>
                      </DetailTableRow>
                      {shown ? (
                        <tr>
                          <td className="p-0" colSpan={columns.span(1)}>
                            <div className="sticky left-0 w-[100cqw] max-w-full p-2 sm:p-3">
                              {detail.isPending ? (
                                <p className="p-3" role="status">
                                  Đang tải chi tiết…
                                </p>
                              ) : null}
                              {detail.isError ? (
                                <p className="p-3" role="alert">
                                  {detail.error.message}
                                </p>
                              ) : null}
                              {detail.data ? (
                                <TransferDetailPanel
                                  detail={detail.data}
                                  onAction={(name) => runAction(record, name)}
                                  onReturn={() => {
                                    returnTransfer.reset();
                                    setReturnId(record.id);
                                    setReturnNote('');
                                  }}
                                  onSave={(draft) => update.mutate({ id: record.id, draft })}
                                  pending={
                                    action.isPending || update.isPending || returnTransfer.isPending
                                  }
                                  permit={permission}
                                  scope={scope}
                                  workspaceFilters={workspaceFilters}
                                />
                              ) : null}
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
          {list.isLoading ? (
            <p className="empty-state" role="status">
              Đang tải phiếu chuyển kho…
            </p>
          ) : null}
          {list.isSuccess && !records.length ? (
            <div className="grid min-h-40 place-content-center justify-items-center gap-2 text-muted">
              <ArrowLeftRight aria-hidden="true" className="size-8" />
              <p>Chưa có yêu cầu chuyển kho phù hợp.</p>
            </div>
          ) : null}
        </section>
        <PaginationFooter
          isLoading={list.isFetching}
          onPageSizeChange={(size) => {
            setLimit(size);
            setPage(1);
          }}
          page={page}
          pageSize={limit}
          setPage={setPage}
          showRange
          total={list.data?.meta.total ?? 0}
          totalLabel="yêu cầu"
          totalPages={list.data?.meta.totalPages ?? 1}
        />
      </div>
      {open ? (
        <TransferForm
          key={currentLocation?.id ?? 'all'}
          currentLocation={currentLocation}
          error={create.error?.message}
          locations={locations.data ?? []}
          onClearError={create.reset}
          onClose={() => setOpen(false)}
          onSubmit={(draft) => create.mutate(draft)}
          pending={create.isPending}
          scope={scope}
        />
      ) : null}
      {returnId ? (
        <Modal
          className="sm:max-w-md!"
          closeDisabled={returnTransfer.isPending}
          description="Phiếu hiện tại sẽ được xác nhận đã nhận hàng và tạo một phiếu trả chuyển về nơi gửi ban đầu."
          onClose={() => {
            if (!returnTransfer.isPending) {
              setReturnId(null);
            }
          }}
          open
          title="Xác nhận trả hàng"
        >
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();

              if (returnNote.trim() && !returnTransfer.isPending) {
                returnTransfer.mutate({ id: returnId, note: returnNote.trim() });
              }
            }}
          >
            <label className="field">
              <span>
                Lý do trả hàng
                <RequiredMark />
              </span>
              <textarea
                className="input min-h-20"
                disabled={returnTransfer.isPending}
                maxLength={2000}
                onChange={(event) => setReturnNote(event.target.value)}
                placeholder="Nhập lý do trả hàng"
                required
                value={returnNote}
              />
            </label>
            {returnTransfer.isError ? (
              <p className="error-block" role="alert">
                {returnTransfer.error.message}
              </p>
            ) : null}
            <div className="modal-footer">
              <button
                className="btn"
                disabled={returnTransfer.isPending}
                onClick={() => setReturnId(null)}
                type="button"
              >
                Quay lại
              </button>
              <button
                className="btn btn-danger"
                disabled={!returnNote.trim() || returnTransfer.isPending}
                type="submit"
              >
                {returnTransfer.isPending ? 'Đang trả hàng…' : 'Xác nhận trả hàng'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </ProtectedAuthShell>
  );
}
