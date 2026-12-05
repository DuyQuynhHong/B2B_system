'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/features/auth/auth.store';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';

const labels = {
  DRAFT: 'Nháp',
  SENT: 'Đã gửi',
  ACCEPTED: 'Đã chấp nhận',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};

type Status = keyof typeof labels;
type Option = { id: string; name: string; code?: string; sellingPrice?: string };
type Line = {
  productId: string;
  itemCode: string;
  itemName: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
};
type Quote = {
  id: string;
  code: string;
  branchId: string;
  branch: { name: string };
  customerId: string | null;
  customerName: string;
  status: Status;
  validUntil: string;
  note: string | null;
  totalAmount: string;
  version: number;
  items: Line[];
};
type DraftLine = { key: string; product: Option | null; quantity: string; unitPrice: string };
type Page<T> = ApiSuccess<T[]> & {
  meta: { page: number; limit: number; total: number; totalPages: number };
};
const currency = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const endpoint = '/quotations';
const transitions: Record<Status, readonly Status[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: [],
  REJECTED: [],
  CANCELLED: [],
};
const actions: Partial<Record<Status, string>> = {
  SENT: 'Đánh dấu đã gửi',
  ACCEPTED: 'Ghi nhận chấp nhận',
  REJECTED: 'Ghi nhận từ chối',
  CANCELLED: 'Hủy báo giá',
};

function queryPath(path: string, values: Record<string, string>) {
  return path + '?' + new URLSearchParams(Object.entries(values).filter(([, value]) => value));
}

function emptyLine(): DraftLine {
  return { key: crypto.randomUUID(), product: null, quantity: '1', unitPrice: '' };
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Không thể tải dữ liệu. Hãy thử lại.';
}

export function QuotationsScreen() {
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const scope = useAuthStore((state) => state.session?.user);
  const canRead = !!permissions?.includes('orders.read');
  const canWrite = !!permissions?.includes('orders.write');
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, select] = useState<string | null>(null);
  const [editing, edit] = useState<Quote | 'new' | null>(null);
  const cache = useQueryClient();
  const base = ['quotation', scope?.businessId, scope?.id];
  const detailKey = [...base, 'detail', selected];
  const list = useQuery({
    queryKey: [...base, 'list', page, status, search],
    enabled: canRead,
    queryFn: () =>
      apiClient.get<Page<Quote>>(
        queryPath(endpoint, { page: String(page), status, keyword: search }),
      ),
  });
  const detail = useQuery({
    queryKey: detailKey,
    enabled: canRead && !!selected,
    queryFn: async () => (await apiClient.get<ApiSuccess<Quote>>(`${endpoint}/${selected}`)).data,
  });
  const change = useMutation({
    mutationFn: async ({ quote, state }: { quote: Quote; state: Status }) =>
      (
        await apiClient.patch<ApiSuccess<Quote>>(`${endpoint}/${quote.id}/status`, {
          status: state,
          version: quote.version,
        })
      ).data,
    onSuccess: (row) => {
      cache.setQueryData(detailKey, row);
      void cache.invalidateQueries({ queryKey: [...base, 'list'] });
    },
  });

  if (!canRead) {
    return <p>Tài khoản chưa có quyền xem báo giá.</p>;
  }

  const row = detail.data;

  return (
    <section className="grid gap-4">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(keyword.trim());
          setPage(1);
        }}
      >
        <label className="grid flex-1 gap-1 text-sm">
          Tìm theo mã hoặc khách hàng
          <Input
            value={keyword}
            maxLength={200}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
        <label className="grid min-w-36 gap-1 text-sm">
          Trạng thái
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả</option>
            {Object.entries(labels).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <Button className="!w-auto" type="submit">
          Tìm
        </Button>
        {canWrite && (
          <Button className="!w-auto" onClick={() => edit('new')}>
            Tạo báo giá
          </Button>
        )}
      </form>
      {list.isPending && <p role="status">Đang tải báo giá…</p>}
      {list.isError && (
        <p role="alert">
          {message(list.error)}{' '}
          <button type="button" className="underline" onClick={() => void list.refetch()}>
            Thử lại
          </button>
        </p>
      )}
      {list.data && (
        <>
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {[
                    'Mã báo giá',
                    'Khách hàng',
                    'Chi nhánh',
                    'Hiệu lực đến',
                    'Trạng thái',
                    'Tổng tiền',
                  ].map((label) => (
                    <th className="px-3 py-3" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.data.data.map((quote) => (
                  <tr className="border-t border-border" key={quote.id}>
                    <td className="px-3 py-3">
                      <button
                        className="font-semibold text-primary underline"
                        type="button"
                        onClick={() => {
                          change.reset();
                          select(quote.id);
                        }}
                      >
                        {quote.code}
                      </button>
                    </td>
                    <td className="px-3 py-3">{quote.customerName}</td>
                    <td className="px-3 py-3">{quote.branch.name}</td>
                    <td className="whitespace-nowrap px-3 py-3">{quote.validUntil.slice(0, 10)}</td>
                    <td className="px-3 py-3">{labels[quote.status]}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                      {currency.format(Number(quote.totalAmount))} đ
                    </td>
                  </tr>
                ))}
                {!list.data.data.length && (
                  <tr>
                    <td className="px-3 py-4" colSpan={6}>
                      Chưa có báo giá phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationFooter
            page={page}
            setPage={setPage}
            totalPages={list.data.meta.totalPages}
            total={list.data.meta.total}
            totalLabel="báo giá"
          />
        </>
      )}
      <Modal
        open={!!selected && !editing}
        onClose={() => select(null)}
        closeDisabled={change.isPending}
        title={row?.code ?? 'Chi tiết báo giá'}
        className="max-w-3xl"
      >
        {detail.isPending && <p role="status">Đang tải chi tiết…</p>}
        {detail.isError && (
          <p role="alert">
            {message(detail.error)}{' '}
            <button className="underline" type="button" onClick={() => void detail.refetch()}>
              Thử lại
            </button>
          </p>
        )}
        {row && (
          <div className="grid gap-4 text-sm">
            <p>
              {row.customerName} · {row.branch.name} · {labels[row.status]}
            </p>
            <p>Hiệu lực đến {row.validUntil.slice(0, 10)}</p>
            {row.note && <p className="whitespace-pre-wrap">{row.note}</p>}
            <ul className="divide-y divide-border">
              {row.items.map((item) => (
                <li className="flex justify-between gap-3 py-2" key={item.productId}>
                  <span>
                    {item.itemName} ({item.itemCode}) × {item.quantity}
                  </span>
                  <strong>{currency.format(Number(item.lineTotal))} đ</strong>
                </li>
              ))}
            </ul>
            <p className="text-right font-semibold">
              Tổng tiền {currency.format(Number(row.totalAmount))} đ
            </p>
            {change.isError && (
              <p role="alert">
                {message(change.error)}{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    change.reset();
                    void detail.refetch();
                  }}
                >
                  Tải lại
                </button>
              </p>
            )}
            {canWrite && (
              <div className="flex flex-wrap gap-2">
                {row.status === 'DRAFT' && (
                  <Button className="!w-auto" onClick={() => edit(row)}>
                    Sửa nháp
                  </Button>
                )}
                {transitions[row.status].map((state) => (
                  <Button
                    className="!w-auto"
                    key={state}
                    disabled={change.isPending}
                    onClick={() => change.mutate({ quote: row, state })}
                  >
                    {actions[state]}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
      {editing && (
        <QuotationEditor
          quote={editing === 'new' ? null : editing}
          onClose={() => edit(null)}
          onSaved={(saved) => {
            cache.setQueryData([...base, 'detail', saved.id], saved);
            void cache.invalidateQueries({ queryKey: [...base, 'list'] });
            select(saved.id);
            edit(null);
          }}
        />
      )}
    </section>
  );
}

function QuotationEditor({
  quote,
  onClose,
  onSaved,
}: {
  quote: Quote | null;
  onClose: () => void;
  onSaved: (row: Quote) => void;
}) {
  const context = useAuthStore((state) => state.session?.user);
  const place = context?.managedLocation ?? context?.workLocation;
  const [branchId, setBranch] = useState(
    quote?.branchId ?? (place?.kind === 'branches' ? place.id : (context?.branchId ?? '')),
  );
  const [customer, setCustomer] = useState<Option | null>(
    quote?.customerId ? { id: quote.customerId, name: quote.customerName } : null,
  );
  const [customerSearch, setCustomerSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [validUntil, setValidUntil] = useState(quote?.validUntil.slice(0, 10) ?? '');
  const [note, setNote] = useState(quote?.note ?? '');
  const [items, setItems] = useState<DraftLine[]>(() =>
    quote
      ? quote.items.map((line) => ({
          key: line.productId,
          product: { id: line.productId, name: line.itemName, code: line.itemCode },
          quantity: line.quantity,
          unitPrice: line.unitPrice,
        }))
      : [emptyLine()],
  );
  const base = ['quotation-options', context?.businessId, context?.id];
  const branches = useQuery({
    queryKey: [...base, 'branches'],
    queryFn: () => apiClient.get<Page<Option>>('/branches?limit=100'),
  });
  const customers = useQuery({
    queryKey: [...base, 'customers', customerSearch],
    queryFn: () =>
      apiClient.get<Page<Option>>(
        queryPath('/customers', { keyword: customerSearch.trim(), status: 'ACTIVE', limit: '20' }),
      ),
  });
  const products = useQuery({
    queryKey: [...base, 'products', productSearch],
    queryFn: () =>
      apiClient.get<Page<Option>>(
        queryPath('/products', { keyword: productSearch.trim(), status: 'ACTIVE', limit: '20' }),
      ),
  });
  const branchOptions = branches.data?.data ?? [];
  const customerOptions = customers.data?.data ?? [];
  const productOptions = products.data?.data ?? [];
  const optionsError = branches.error ?? customers.error ?? products.error;
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        branchId,
        customerId: customer?.id,
        validUntil,
        note: note.trim(),
        items: items.map((line) => ({
          productId: line.product?.id,
          quantity: line.quantity,
          ...(line.unitPrice ? { unitPrice: line.unitPrice } : {}),
        })),
      };
      const response = quote
        ? await apiClient.patch<ApiSuccess<Quote>>(`${endpoint}/${quote.id}`, {
            ...body,
            version: quote.version,
          })
        : await apiClient.post<ApiSuccess<Quote>>(endpoint, body);

      return response.data;
    },
    onSuccess: onSaved,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  function updateLine(key: string, change: Partial<DraftLine>) {
    setItems((previous) =>
      previous.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );
  }

  return (
    <Modal
      open
      title={quote ? 'Sửa báo giá nháp' : 'Tạo báo giá'}
      onClose={onClose}
      closeDisabled={save.isPending}
      className="max-w-4xl"
    >
      <form className="grid gap-4 text-sm" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            Chi nhánh
            <Select required value={branchId} onChange={(event) => setBranch(event.target.value)}>
              <option value="">Chọn chi nhánh</option>
              {branchId && !branchOptions.some((option) => option.id === branchId) && (
                <option value={branchId}>
                  {quote?.branch.name ?? place?.name ?? 'Chi nhánh được cấp'}
                </option>
              )}
              {branchOptions.map((option) => (
                <option value={option.id} key={option.id}>
                  {option.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1">
            Hiệu lực đến{' '}
            <Input
              required
              type="date"
              value={validUntil}
              onChange={(event) => setValidUntil(event.target.value)}
            />
          </label>
          <label className="grid gap-1">
            Tìm khách hàng{' '}
            <Input
              maxLength={200}
              value={customerSearch}
              onChange={(event) => setCustomerSearch(event.target.value)}
            />
          </label>
          <label className="grid gap-1">
            Khách hàng
            <Select
              required
              value={customer?.id ?? ''}
              onChange={(event) =>
                setCustomer(
                  customerOptions.find((option) => option.id === event.target.value) ?? null,
                )
              }
            >
              <option value="">Chọn khách hàng</option>
              {customer && !customerOptions.some((option) => option.id === customer.id) && (
                <option value={customer.id}>{customer.name}</option>
              )}
              {customerOptions.map((option) => (
                <option value={option.id} key={option.id}>
                  {option.code} · {option.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <label className="grid gap-1">
          Tìm sản phẩm theo mã hoặc tên{' '}
          <Input
            maxLength={200}
            value={productSearch}
            onChange={(event) => setProductSearch(event.target.value)}
          />
        </label>
        {items.map((line, index) => (
          <div
            className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]"
            key={line.key}
          >
            <label className="grid gap-1">
              Sản phẩm {index + 1}
              <Select
                required
                value={line.product?.id ?? ''}
                onChange={(event) => {
                  const product =
                    productOptions.find((option) => option.id === event.target.value) ?? null;

                  updateLine(line.key, { product, unitPrice: product?.sellingPrice ?? '' });
                }}
              >
                <option value="">Chọn sản phẩm</option>
                {line.product &&
                  !productOptions.some((option) => option.id === line.product?.id) && (
                    <option value={line.product.id}>
                      {line.product.code} · {line.product.name}
                    </option>
                  )}
                {productOptions.map((option) => (
                  <option value={option.id} key={option.id}>
                    {option.code} · {option.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-1">
              Số lượng{' '}
              <Input
                required
                type="number"
                min="0.001"
                max="999999999.999"
                step="0.001"
                value={line.quantity}
                onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
              />
            </label>
            <label className="grid gap-1">
              Đơn giá (đ){' '}
              <Input
                type="number"
                min="0"
                max="999999999999.9999"
                step="0.0001"
                value={line.unitPrice}
                onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })}
              />
            </label>
            <button
              className="self-end px-2 py-3 underline disabled:opacity-40"
              type="button"
              disabled={items.length === 1}
              onClick={() => setItems(items.filter((item) => item.key !== line.key))}
            >
              Bỏ dòng
            </button>
          </div>
        ))}
        <button
          className="justify-self-start font-semibold text-primary underline"
          type="button"
          disabled={items.length >= 100}
          onClick={() => setItems([...items, emptyLine()])}
        >
          Thêm dòng hàng
        </button>
        <label className="grid gap-1">
          Ghi chú{' '}
          <Textarea
            value={note}
            maxLength={2000}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {optionsError && <p role="alert">{message(optionsError)}</p>}
        {save.isError && <p role="alert">{message(save.error)}</p>}
        <Button className="!w-auto justify-self-end" type="submit" disabled={save.isPending}>
          {save.isPending ? 'Đang lưu…' : 'Lưu báo giá nháp'}
        </Button>
      </form>
    </Modal>
  );
}
