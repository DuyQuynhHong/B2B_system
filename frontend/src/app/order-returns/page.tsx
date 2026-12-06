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
import { appRoutes } from '@/lib/routes';
import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

interface OrderDetail extends RetailRecord {
  items: RetailRecord[];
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
  const [orderSearch, setOrderSearch] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [form, setForm] = useState({
    orderId: '',
    orderItemId: '',
    quantity: '1',
    reason: '',
    condition: 'RESALABLE',
  });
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
    enabled: Boolean(canCreate && open && orderSearch.trim() && !form.orderId),
  });
  const orderLookup = useQuery({
    queryKey: ['return-order-lookup', workspaceFilters],
    queryFn: () => listResource('orders', { ...workspaceFilters, limit: 100 }),
    enabled: canReadOrders,
  });
  const order = useQuery({
    queryKey: ['return-order-detail', form.orderId],
    queryFn: () => getResource<OrderDetail>(`/orders/${encodeURIComponent(form.orderId)}`),
    enabled: Boolean(canCreate && form.orderId),
  });
  const matchingOrders = orders.data?.data ?? [];
  const create = useMutation({
    meta: { successMessage: 'Đã tạo phiếu trả hàng.' },
    mutationFn: () =>
      createResource('returns', {
        orderId: form.orderId,
        reason: form.reason.trim(),
        items: [
          { orderItemId: form.orderItemId, quantity: form.quantity, condition: form.condition },
        ],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ orderId: '', orderItemId: '', quantity: '1', reason: '', condition: 'RESALABLE' });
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
                <tr key={item.id}>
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
                </tr>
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
      <Modal
        className="sm:max-w-2xl"
        onClose={() => setOpen(false)}
        open={open}
        title="Tạo đơn hoàn hàng"
        description="Chọn đơn đã xuất kho, nhập số lượng từng dòng khách trả về. Tồn kho chỉ thay đổi khi kiểm hàng."
      >
        <div className="form-grid">
          <div className="field form-grid-full">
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
                setForm({ ...form, orderId: '', orderItemId: '' });
              }}
              onSelect={(item) => {
                setForm({ ...form, orderId: item.id, orderItemId: '' });
                setOrderSearch(String(item.code ?? ''));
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
              showResults={Boolean(!form.orderId && orderSearch.trim())}
              value={orderSearch}
            />
            {!form.orderId ? (
              <p className="order-returns-hint">
                Chỉ đơn đang vận chuyển, đã nhận hoặc hoàn thành mới hoàn được. Đơn chưa xuất kho
                thì hủy đơn.
              </p>
            ) : null}
          </div>
          {form.orderId ? (
            <>
              <div className="field">
                <label htmlFor="return-item">
                  Hàng trả
                  <RequiredMark />
                </label>
                <select
                  className="input"
                  id="return-item"
                  onChange={(event) => setForm({ ...form, orderItemId: event.target.value })}
                  value={form.orderItemId}
                >
                  <option value="">Chọn dòng hàng</option>
                  {order.data?.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {String(item.productId ?? item.comboId ?? item.id)} ·{' '}
                      {String(item.quantity ?? '')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="return-quantity">
                  Số lượng
                  <RequiredMark />
                </label>
                <QuantityInput
                  id="return-quantity"
                  min="0.001"
                  onValueChange={(value) => setForm({ ...form, quantity: value })}
                  step="any"

                  value={form.quantity}
                />
              </div>
              <div className="field">
                <label htmlFor="return-condition">
                  Tình trạng
                  <RequiredMark />
                </label>
                <select
                  className="input"
                  id="return-condition"
                  onChange={(event) => setForm({ ...form, condition: event.target.value })}
                  value={form.condition}
                >
                  <option value="RESALABLE">Bán lại được</option>
                  <option value="DAMAGED">Hư hỏng</option>
                  <option value="DEFECTIVE">Lỗi</option>
                  <option value="OTHER">Khác</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="return-reason">
                  Lý do
                  <RequiredMark />
                </label>
                <input
                  className="input"
                  id="return-reason"
                  onChange={(event) => setForm({ ...form, reason: event.target.value })}
                  value={form.reason}
                />
              </div>
            </>
          ) : null}
        </div>
        {order.isError || create.isError ? (
          <p className="field-error" role="alert">
            {order.error?.message ?? create.error?.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.orderId ||
              !form.orderItemId ||
              !form.reason.trim() ||
              Number(form.quantity) <= 0 ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Tạo đơn hoàn
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
