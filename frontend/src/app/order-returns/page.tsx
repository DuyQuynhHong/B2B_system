'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw, Search } from 'lucide-react';
import { useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { SearchList } from '@/components/ui/search-list';
import { QuantityInput } from '@/components/ui/quantity-input';
import { Modal } from '@/components/ui/modal';
import { SalesTable } from '@/components/ui/sales-table';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import Link from 'next/link';
import { appRoutes } from '@/lib/routes';
import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  resourcePath,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

interface OrderDetail extends RetailRecord {
  items: RetailRecord[];
}

const reasons = [
  { value: 'Khách trả hàng', label: 'Khách trả hàng' },
  { value: 'Giao thất bại', label: 'Giao thất bại' },
];

const returnConditions = [
  { value: 'RESALABLE', label: 'Bán lại được' },
  { value: 'DAMAGED', label: 'Hư hỏng' },
  { value: 'DEFECTIVE', label: 'Lỗi' },
  { value: 'OTHER', label: 'Khác' },
];

function ReturnDetail({
  item,
  canReadOrders,
  onClose,
}: {
  item: RetailRecord;
  canReadOrders: boolean;
  onClose: () => void;
}) {
  const detail = useQuery({
    queryKey: ['returns', 'detail', item.id],
    queryFn: () =>
      getResource<RetailRecord & { items: RetailRecord[] }>(resourcePath('returns', item.id)),
  });
  const orderId = String(item.orderId ?? '');
  const order = useQuery({
    queryKey: ['return-source-order', orderId],
    queryFn: () => getResource<OrderDetail>(resourcePath('orders', orderId)),
    enabled: canReadOrders && Boolean(orderId),
  });

  return (
    <Modal open onClose={onClose} title={`Phiếu hoàn ${String(item.code ?? '')}`}>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted">Lý do</dt>
          <dd>{String(item.reason || '—')}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Đơn gốc</dt>
          <dd>
            {canReadOrders && orderId ? (
              <Link className="text-primary underline" href={appRoutes.orderDetail(orderId)}>
                {String(order.data?.code ?? item.orderCode ?? 'Xem đơn hàng')}
              </Link>
            ) : (
              String(item.orderCode || '—')
            )}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted">Ghi chú</dt>
          <dd className="wrap-anywhere">{String(item.note || '—')}</dd>
        </div>
      </dl>
      {detail.isPending ? <p role="status">Đang tải hàng hoàn…</p> : null}
      {detail.isError ? <p role="alert">{detail.error.message}</p> : null}
      {detail.data?.items.length ? (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {detail.data.items.map((line, index) => {
            const source = order.data?.items.find(({ id }) => id === line.orderItemId);
            const condition = returnConditions.find(({ value }) => value === line.condition);

            return (
              <li className="flex flex-wrap justify-between gap-2 p-3" key={line.id}>
                <strong>
                  {String(source?.itemName ?? source?.itemCode ?? `Mặt hàng ${index + 1}`)}
                </strong>
                <span>
                  {String(line.quantity)} · {condition?.label ?? '—'}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {detail.isSuccess ? (
        <p className="mt-4 text-right font-semibold">
          Giá trị hoàn {Number(detail.data.refundAmount ?? 0).toLocaleString('vi-VN')} ₫
        </p>
      ) : null}
    </Modal>
  );
}

export default function OrderReturnsPage() {
  const workspaceFilters = useWorkspaceLocationFilters();
  const columns = useTableColumns({
    code: 'Mã đơn hoàn',
    order: 'Đơn hàng',
    reason: 'Lý do',
    status: 'Trạng thái',
    quantity: 'Số hàng',
    createdAt: 'Ngày tạo',
    actions: 'Thao tác',
  });
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const canReadOrders = permissions?.includes('orders.read') ?? false;
  const canCreate = canReadOrders && permissions?.includes('returns.write');
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [open, setOpen] = useState(false);
  const [selectedReturn, setSelectedReturn] = useState<RetailRecord>();
  const [orderSearch, setOrderSearch] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<RetailRecord>();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [conditions, setConditions] = useState<Record<string, string>>({});
  const [reason, setReason] = useState(reasons[0]!.value);
  const [note, setNote] = useState('');
  const returns = useQuery({
    queryKey: ['returns', workspaceFilters, keyword, status, page, pageSize],
    queryFn: () =>
      listResource('returns', {
        ...workspaceFilters,
        keyword,
        workflowStatus: status || undefined,
        page,
        limit: pageSize,
      }),
  });
  const orders = useQuery({
    queryKey: ['return-orders', workspaceFilters, orderSearch, orderPage],
    queryFn: () =>
      listResource('orders', {
        ...workspaceFilters,
        keyword: orderSearch.trim(),
        status: 'COMPLETED',
        page: orderPage,
        limit: 10,
      }),
    enabled: Boolean(canCreate && open && orderSearch.trim() && !selectedOrder),
  });
  const orderLookup = useQuery({
    queryKey: ['return-order-lookup', workspaceFilters],
    queryFn: () => listResource('orders', { ...workspaceFilters, limit: 100 }),
    enabled: canReadOrders,
  });
  const order = useQuery({
    queryKey: ['return-order-detail', selectedOrder?.id, workspaceFilters],
    queryFn: () => {
      const query = new URLSearchParams();

      if (workspaceFilters.branchId) {
        query.set('branchId', workspaceFilters.branchId);
      }

      if (workspaceFilters.warehouseId) {
        query.set('warehouseId', workspaceFilters.warehouseId);
      }

      return getResource<OrderDetail>(`/orders/${encodeURIComponent(selectedOrder!.id)}?${query}`);
    },
    enabled: Boolean(canCreate && open && selectedOrder),
  });
  const matchingOrders = orders.data?.data ?? [];
  const orderItems = order.data?.items ?? [];
  const hasInvalidQuantity = orderItems.some(({ id, quantity }) => {
    const value = quantities[id] || '0';

    return !/^\d+(?:\.\d{1,3})?$/.test(value) || Number(value) > Number(quantity);
  });
  const returnItems = orderItems
    .filter(({ id }) => Number(quantities[id]) > 0)
    .map(({ id }) => ({
      orderItemId: id,
      quantity: quantities[id],
      condition: conditions[id] ?? 'RESALABLE',
    }));

  function clearOrder() {
    setSelectedOrder(undefined);
    setQuantities({});
    setConditions({});
    setOrderSearch('');
    setOrderPage(1);
  }

  const create = useMutation({
    meta: { successMessage: 'Đã tạo phiếu trả hàng.' },
    mutationFn: () =>
      createResource('returns', {
        orderId: selectedOrder?.id,
        reason,
        note: note.trim() || undefined,
        items: returnItems,
      }),
    onSuccess: async () => {
      setOpen(false);
      clearOrder();
      setReason(reasons[0]!.value);
      setNote('');
      await client.invalidateQueries({ queryKey: ['returns'] });
    },
  });
  const action = useMutation({
    meta: { successMessage: 'Đã cập nhật phiếu trả hàng.' },
    mutationFn: ({ id, name, body }: { id: string; name: string; body?: unknown }) =>
      postResourceAction(`/returns/${encodeURIComponent(id)}/${name}`, body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['returns'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
      await client.invalidateQueries({ queryKey: ['order-detail'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hoàn hàng">
      <div className="catalog-list ikiot-inner-page staffs-page orders-list-page order-returns-page">
        <CatalogListHeading
          scoped
          section="Đơn hàng"
          title="Hoàn hàng"
          description="Tạo đơn hoàn và kiểm từng dòng hàng trả về"
          sectionHref={appRoutes.orders}
          actions={
            <button
              className="btn btn-primary"
              disabled={!canCreate}
              onClick={() => setOpen(true)}
              type="button"
            >
              <Plus className="size-4" aria-hidden="true" /> Tạo đơn hoàn
            </button>
          }
        />

        <section className="orders-list-content">
          <TableToolbar
            columns={columns}
            filtersClassName="order-returns-toolbar catalog-list-filters"
          >
            <label className="orders-list-search catalog-list-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm đơn hoàn"
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
                placeholder="Mã đơn hoàn, mã đơn, khách hàng"
                value={keyword}
              />
            </label>
            <SearchFilter
              ariaLabel="Trạng thái"
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả trạng thái' },
                { value: 'REQUESTED', label: 'Yêu cầu hoàn' },
                { value: 'INSPECTING', label: 'Đang kiểm tra hàng hoàn' },
                { value: 'PROCESSED', label: 'Hoàn tất xử lý' },
                { value: 'CANCELLED', label: 'Đã hủy' },
              ]}
              triggerClassName="orders-list-select"
              value={status}
            />
          </TableToolbar>
          {returns.isError || action.isError ? (
            <p className="error-block" role="alert">
              {returns.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <SalesTable
            tableClassName="order-returns-table"
            state={
              <>
                {returns.data?.data.length === 0 ? (
                  <div className="orders-list-state">
                    <RotateCcw aria-hidden="true" />
                    <strong>Chưa có đơn hoàn nào</strong>
                    <span>Chưa có đơn hoàn nào phù hợp với bộ lọc hiện tại</span>
                  </div>
                ) : null}
              </>
            }
          >
            <thead>
              <tr>
                <th {...columns.cell('code')}>{columns.label('code')}</th>
                <th {...columns.cell('order')}>{columns.label('order')}</th>
                <th {...columns.cell('reason')}>{columns.label('reason')}</th>
                <th {...columns.cell('status')}>{columns.label('status')}</th>
                <th {...columns.cell('quantity')}>{columns.label('quantity')}</th>
                <th {...columns.cell('createdAt')}>{columns.label('createdAt')}</th>
                <th {...columns.cell('actions')}>{columns.label('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {returns.data?.data.map((item) => (
                <DetailTableRow key={item.id} onOpen={() => setSelectedReturn(item)}>
                  <td {...columns.cell('code')}>{String(item.code ?? '')}</td>
                  <td {...columns.cell('order')}>
                    {String(
                      item.orderCode ??
                        orderLookup.data?.data.find((order) => order.id === item.orderId)?.code ??
                        item.orderId ??
                        '—',
                    )}
                  </td>
                  <td {...columns.cell('reason')} className="return-reason">
                    {String(item.reason ?? '')}
                    {typeof item.note === 'string' && item.note ? (
                      <small className="block wrap-anywhere text-muted">{item.note}</small>
                    ) : null}
                  </td>
                  <td {...columns.cell('status')}>
                    <span className="orders-list-status">
                      {(
                        {
                          DRAFT: 'Yêu cầu hoàn',
                          CONFIRMED: 'Đang kiểm tra hàng hoàn',
                          RECEIVED: 'Đang kiểm tra hàng hoàn',
                          PARTIALLY_REFUNDED: 'Đang kiểm tra hàng hoàn',
                          REFUNDED: 'Đang kiểm tra hàng hoàn',
                          COMPLETED: 'Hoàn tất xử lý',
                          CANCELLED: 'Đã hủy',
                        } as Record<string, string>
                      )[String(item.status)] ?? String(item.status ?? '')}
                    </span>
                  </td>
                  <td {...columns.cell('quantity')}>
                    {String(item.totalQuantity ?? item.itemCount ?? '—')}
                  </td>
                  <td {...columns.cell('createdAt')}>
                    {item.createdAt
                      ? new Date(String(item.createdAt)).toLocaleString('vi-VN')
                      : '—'}
                  </td>
                  <td {...columns.cell('actions')}>
                    {item.status === 'DRAFT' && permissions?.includes('returns.confirm') ? (
                      <button
                        className="btn"
                        disabled={action.isPending}
                        onClick={() => action.mutate({ id: item.id, name: 'confirm' })}
                        type="button"
                      >
                        Xác nhận
                      </button>
                    ) : null}
                    {item.status === 'CONFIRMED' && permissions?.includes('returns.receive') ? (
                      <button
                        className="btn"
                        disabled={action.isPending}
                        onClick={() => action.mutate({ id: item.id, name: 'receive' })}
                        type="button"
                      >
                        Nhận hàng
                      </button>
                    ) : null}
                    {item.status === 'RECEIVED' && permissions?.includes('returns.refund') ? (
                      <button
                        className="btn"
                        disabled={action.isPending}
                        onClick={() =>
                          action.mutate({
                            id: item.id,
                            name: 'refund',
                            body: { method: 'CASH', idempotencyKey: crypto.randomUUID() },
                          })
                        }
                        type="button"
                      >
                        Hoàn tiền mặt
                      </button>
                    ) : null}
                    {item.status === 'REFUNDED' && permissions?.includes('returns.complete') ? (
                      <button
                        className="btn"
                        disabled={action.isPending}
                        onClick={() => action.mutate({ id: item.id, name: 'complete' })}
                        type="button"
                      >
                        Hoàn tất
                      </button>
                    ) : null}
                  </td>
                </DetailTableRow>
              ))}
            </tbody>
          </SalesTable>
        </section>
        <PaginationFooter
          ariaLabel="Phân trang đơn hoàn"
          className="orders-list-pagination"
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          total={returns.data?.meta.total ?? 0}
          totalPages={returns.data?.meta.totalPages ?? 1}
          totalLabel="đơn hoàn"
          showRange
        />
      </div>
      {selectedReturn ? (
        <ReturnDetail
          item={selectedReturn}
          canReadOrders={canReadOrders}
          onClose={() => setSelectedReturn(undefined)}
        />
      ) : null}
      <Modal
        className="sm:max-w-2xl!"
        closeDisabled={create.isPending}
        footer={
          <>
            <button
              className="btn"
              disabled={create.isPending}
              onClick={() => setOpen(false)}
              type="button"
            >
              Hủy
            </button>
            <button
              className="btn btn-primary"
              disabled={
                !canCreate ||
                !selectedOrder ||
                !returnItems.length ||
                hasInvalidQuantity ||
                create.isPending
              }
              onClick={() => create.mutate()}
              type="button"
            >
              Tạo đơn hoàn
            </button>
          </>
        }
        onClose={() => setOpen(false)}
        open={open}
        scrollBody
        title="Tạo đơn hoàn hàng"
        description="Chọn đơn đã hoàn thành, nhập số lượng từng mặt hàng trả về. Tồn kho chỉ thay đổi khi kiểm hàng."
      >
        <div className="grid gap-4">
          {selectedOrder ? (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
              <p className="min-w-0 wrap-anywhere">
                <strong>{String(selectedOrder.code ?? selectedOrder.id)}</strong>
                {selectedOrder.customerName || order.data?.customerName ? (
                  <span className="text-muted">
                    {' '}
                    · {String(selectedOrder.customerName ?? order.data?.customerName)}
                  </span>
                ) : null}
              </p>
              <button
                className="btn"
                disabled={create.isPending}
                onClick={clearOrder}
                type="button"
              >
                Đổi đơn
              </button>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="return-order">
                Tìm đơn hàng
                <RequiredMark />
              </label>
              <SearchList
                ariaLabel="Tìm đơn hàng"
                autoFocus
                emptyMessage="Không tìm thấy đơn hàng có thể hoàn."
                error={orders.error?.message}
                footer={
                  (orders.data?.meta.totalPages ?? 1) > 1 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <button
                        className="btn"
                        disabled={orderPage <= 1}
                        onClick={() => setOrderPage(orderPage - 1)}
                        type="button"
                      >
                        Trước
                      </button>
                      <span>
                        Trang {orderPage}/{orders.data?.meta.totalPages}
                      </span>
                      <button
                        className="btn"
                        disabled={orderPage >= (orders.data?.meta.totalPages ?? 1)}
                        onClick={() => setOrderPage(orderPage + 1)}
                        type="button"
                      >
                        Tiếp
                      </button>
                    </div>
                  ) : undefined
                }
                inputId="return-order"
                items={matchingOrders}
                loading={orders.isFetching}
                loadingMessage="Đang tìm đơn hàng…"
                onChange={(text) => {
                  setOrderSearch(text);
                  setOrderPage(1);
                }}
                onSelect={(item) => {
                  setSelectedOrder(item);
                }}
                placeholder="Mã đơn, tên hoặc số điện thoại khách"
                renderItem={(item) => (
                  <span className="grid min-w-0 gap-0.5">
                    <strong>{String(item.code ?? '')}</strong>
                    <small className="text-muted">
                      {String(item.customerName ?? item.customerPhone ?? '')}
                    </small>
                  </span>
                )}
                showResults={Boolean(orderSearch.trim())}
                value={orderSearch}
              />
            </div>
          )}
          {selectedOrder && order.isFetching && !order.data ? (
            <p role="status">Đang tải mặt hàng…</p>
          ) : null}
          {orderItems.map((item) => (
            <div
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
              key={item.id}
            >
              <div className="min-w-0 wrap-anywhere">
                <strong>{String(item.itemName ?? item.itemCode ?? 'Mặt hàng')}</strong>
                <p className="text-xs text-muted">
                  {item.itemCode ? `${String(item.itemCode)} · ` : ''}
                  đã giao {String(item.quantity)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="w-24">
                  <QuantityInput
                    aria-label={`Số lượng trả ${String(item.itemName ?? item.itemCode ?? '')}`}
                    disabled={create.isPending}
                    max={Number(item.quantity)}
                    onValueChange={(value) =>
                      setQuantities((current) => ({ ...current, [item.id]: value }))
                    }
                    step="any"
                    value={quantities[item.id] ?? '0'}
                  />
                </div>
                <span className="text-xs text-muted">/ {String(item.quantity)}</span>
              </div>
            </div>
          ))}
          {hasInvalidQuantity ? (
            <p className="field-error" role="alert">
              Số lượng trả phải từ 0 đến số lượng đã giao, tối đa 3 chữ số thập phân.
            </p>
          ) : null}
          <div className="field max-w-xs">
            <label htmlFor="return-reason">
              Lý do
              <RequiredMark />
            </label>
            <SearchFilter
              options={reasons}
              onChange={setReason}
              required
              triggerId="return-reason"
              value={reason}
            />
          </div>
          <div className="field">
            <label htmlFor="return-note">Ghi chú (Tùy chọn)</label>
            <textarea
              className="input min-h-16"
              id="return-note"
              maxLength={2000}
              onChange={(event) => setNote(event.target.value)}
              value={note}
            />
          </div>
          {returnItems.length ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">Tình trạng hàng trả</summary>
              <div className="mt-2 grid gap-2">
                {orderItems
                  .filter(({ id }) => Number(quantities[id]) > 0)
                  .map((item) => (
                    <div className="field" key={item.id}>
                      <label htmlFor={`return-condition-${item.id}`}>
                        {String(item.itemName ?? item.itemCode ?? 'Mặt hàng')}
                      </label>
                      <SearchFilter
                        options={returnConditions}
                        onChange={(value) =>
                          setConditions((current) => ({ ...current, [item.id]: value }))
                        }
                        triggerId={`return-condition-${item.id}`}
                        value={conditions[item.id] ?? 'RESALABLE'}
                      />
                    </div>
                  ))}
              </div>
            </details>
          ) : null}
        </div>
        {order.isError || create.isError ? (
          <p className="field-error" role="alert">
            {order.error?.message ?? create.error?.message}
          </p>
        ) : null}
      </Modal>
    </ProtectedAuthShell>
  );
}
