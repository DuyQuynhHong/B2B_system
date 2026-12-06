'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useDeferredValue, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { SearchList } from '@/components/ui/search-list';
import { MoneyInput } from '@/components/ui/money-input';
import { QuantityInput } from '@/components/ui/quantity-input';
import { SearchFilter } from '@/components/ui/search-filter';
import { CatalogItemLabel } from '@/features/catalog/catalog-image';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';

export type TransferLocation = {
  id: string;
  branchId?: string | null;
  name: string;
  type: 'branch' | 'warehouse';
  status?: string;
  canSend?: boolean;
};

export type TransferItemDraft = {
  productId: string;
  quantity: string;
  unitPrice?: string;
  note?: string;
};

export type TransferDraft = {
  kind: 'OUTBOUND' | 'INBOUND';
  sourceWarehouseId: string;
  targetWarehouseId: string;
  note?: string;
  items: TransferItemDraft[];
};

const transferRequestNames = {
  OUTBOUND: 'Yêu cầu chuyển hàng',
  INBOUND: 'Yêu cầu nhận hàng',
} as const;

export type TransferLine = {
  id: string;
  product?: RetailRecord;
  quantity: string;
  price: string;
  note: string;
};

const quantities = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });

export function quantityText(value: unknown) {
  return quantities.format(Number(value ?? 0));
}

export function moneyText(value: unknown) {
  return value == null ? '—' : quantityText(value) + ' ₫';
}

export function locationKind(location?: TransferLocation) {
  return location?.type === 'branch' ? 'Chi nhánh' : 'Kho';
}

export function locationOptions(locations: TransferLocation[], placeholder: string) {
  return [
    { value: '', label: placeholder },
    ...locations.map((location) => ({
      value: location.id,
      label: location.name + ' (' + locationKind(location) + ')',
    })),
  ];
}

export function blankTransferLine(id: string): TransferLine {
  return { id, quantity: '1', price: '', note: '' };
}

function positiveInteger(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function quantityError(line: TransferLine) {
  if (!positiveInteger(line.quantity)) {
    return 'Nhập số nguyên lớn hơn 0.';
  }

  return Number(line.quantity) > Number(line.product?.availableQuantity ?? 0)
    ? 'Vượt tồn khả dụng tại nơi gửi.'
    : '';
}

function priceError(line: TransferLine) {
  const sellingPrice = Number(line.product?.sellingPrice ?? 0);

  if (!positiveInteger(line.price)) {
    return 'Nhập giá nguyên lớn hơn 0.';
  }

  return sellingPrice > 0 && Number(line.price) > sellingPrice
    ? 'Giá chuyển không được cao hơn giá bán (' + moneyText(sellingPrice) + ').'
    : '';
}

export function validTransferLines(lines: TransferLine[], requestingInbound = false) {
  return (
    lines.length > 0 &&
    lines.every(
      (line) => line.product && !quantityError(line) && (requestingInbound || !priceError(line)),
    )
  );
}

export function transferItemPayload(
  lines: TransferLine[],
  requestingInbound = false,
): TransferItemDraft[] {
  return lines.map((line) => ({
    productId: line.product!.id,
    quantity: line.quantity,
    ...(requestingInbound ? {} : { unitPrice: line.price }),
    note: line.note.trim() || undefined,
  }));
}

function ProductLabel({ product }: { product: RetailRecord }) {
  return (
    <CatalogItemLabel
      detail={
        String(product.sku ?? product.code ?? '—') +
        ' · Tồn ' +
        quantityText(product.availableQuantity)
      }
      imageUrl={product.imageUrl}
      name={String(product.name ?? product.id)}
    />
  );
}

export function TransferLineFields({
  lines,
  onChange,
  source,
  scope,
  pending,
  requestingInbound = false,
  inboundTarget,
}: {
  lines: TransferLine[];
  onChange: (lines: TransferLine[]) => void;
  source: string;
  scope: string;
  pending: boolean;
  requestingInbound?: boolean;
  inboundTarget?: string;
}) {
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());
  const canSearchStock = Boolean(source && (!requestingInbound || inboundTarget));
  const stock = useQuery({
    queryKey: ['stock-transfer-source', scope, source, term, inboundTarget],
    queryFn: () =>
      listResource('stock-transfers/source-stock', {
        warehouseId: source,
        targetWarehouseId: inboundTarget,
        keyword: term || undefined,
        limit: 100,
      }),
    enabled: canSearchStock,
  });
  const products = stock.data?.data ?? [];
  const searchLabel = 'Tìm hàng tại nơi gửi';
  const selected = new Set(lines.map((line) => line.product?.id));
  const total = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.price) || 0),
    0,
  );

  function updateLine(id: string, change: Partial<TransferLine>) {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...change } : line)));
  }

  function pickProduct(product: RetailRecord, lineId?: string) {
    const averageCost = Math.round(Number(product.averageCost ?? 0));
    const fields = { product, quantity: '1', price: averageCost > 0 ? String(averageCost) : '' };
    const id = lineId ?? lines.find((line) => !line.product)?.id;

    if (id) {
      updateLine(id, fields);
    } else if (lines.length < 200) {
      onChange([...lines, { ...blankTransferLine(crypto.randomUUID()), ...fields }]);
    }
  }

  return (
    <section aria-label="Hàng hóa cần chuyển" className="grid gap-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {requestingInbound ? 'Danh sách hàng hóa cần nhận' : 'Danh sách hàng hóa cần chuyển'}
        </h3>
        <button
          className="btn"
          disabled={pending || !canSearchStock || lines.length >= 200}
          onClick={() => onChange([...lines, blankTransferLine(crypto.randomUUID())])}
          type="button"
        >
          <Plus aria-hidden="true" className="size-4" /> Thêm dòng
        </button>
      </div>
      <SearchList
        ariaLabel={searchLabel}
        disabled={!canSearchStock || pending}
        emptyMessage="Không tìm thấy hàng khả dụng tại nơi gửi."
        error={stock.error?.message}
        isItemDisabled={() => lines.length >= 200 && lines.every((line) => line.product)}
        items={term ? products.filter((product) => !selected.has(product.id)) : []}
        loading={stock.isPending || term !== search.trim()}
        loadingMessage="Đang tải tồn tại nơi gửi…"
        onChange={setSearch}
        onSelect={(product) => pickProduct(product)}
        placeholder={
          (requestingInbound && !inboundTarget ? 'Chọn nơi nhận trước' : undefined) ??
          (source ? searchLabel + ' theo tên, mã hoặc SKU' : 'Chọn nơi gửi trước')
        }
        renderItem={(product) => <ProductLabel product={product} />}
        showResults={Boolean(
          canSearchStock && (search.trim() || stock.isPending || stock.isError || !products.length),
        )}
        value={search}
      />
      {lines.map((line, index) => {
        const availableProducts = products.filter(
          (product) => product.id === line.product?.id || !selected.has(product.id),
        );
        const options =
          line.product && !availableProducts.some((product) => product.id === line.product?.id)
            ? [line.product, ...availableProducts]
            : availableProducts;
        const invalidQuantity = line.product ? quantityError(line) : '';
        const invalidPrice =
          !requestingInbound && line.product && line.price ? priceError(line) : '';
        const quantityId = 'transfer-quantity-' + line.id;
        const priceId = 'transfer-price-' + line.id;

        return (
          <div
            className="grid min-w-0 gap-3 rounded-xl border border-border bg-surface-overlay p-3"
            key={line.id}
          >
            <div className="flex items-end gap-2">
              <div className="field min-w-0 flex-1">
                <span>
                  Hàng hóa
                  <RequiredMark />
                </span>
                <SearchFilter
                  ariaLabel={'Hàng hóa dòng ' + (index + 1)}
                  required
                  disabled={!canSearchStock || pending || (!options.length && !line.product)}
                  onChange={(value) => {
                    const chosen = options.find((product) => product.id === value);

                    if (chosen && chosen.id !== line.product?.id) {
                      pickProduct(chosen, line.id);
                    }
                  }}
                  options={options.map((product) => ({
                    value: product.id,
                    label: String(product.name ?? product.id),
                    content: <ProductLabel product={product} />,
                  }))}
                  triggerClassName="ikiot-filter w-full! min-w-0"
                  triggerContent={
                    line.product ? <ProductLabel product={line.product} /> : undefined
                  }
                  triggerLabel="Chọn hàng hóa"
                  value={line.product?.id ?? ''}
                />
              </div>
              <button
                aria-label={'Xóa dòng ' + (index + 1)}
                className="btn btn-danger shrink-0"
                disabled={pending || lines.length === 1}
                onClick={() => onChange(lines.filter((item) => item.id !== line.id))}
                type="button"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div
              className={`grid grid-cols-1 gap-3 ${requestingInbound ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}
            >
              <div className="field min-w-0">
                <label htmlFor={quantityId}>
                  Số lượng
                  <RequiredMark />
                </label>
                <QuantityInput
                  aria-invalid={Boolean(invalidQuantity)}
                  digitsOnly
                  disabled={!line.product || pending}
                  id={quantityId}
                  max={Math.floor(Number(line.product?.availableQuantity ?? 0))}
                  min={1}
                  onValueChange={(quantity) => updateLine(line.id, { quantity })}
                  value={line.quantity}
                />
                {line.product ? (
                  <small className={invalidQuantity ? 'text-error-text' : 'text-muted'}>
                    {invalidQuantity || 'Khả dụng ' + quantityText(line.product.availableQuantity)}
                  </small>
                ) : null}
              </div>
              {!requestingInbound ? (
                <div className="field min-w-0">
                  <label htmlFor={priceId}>
                    Giá chuyển (đ)
                    <RequiredMark />
                  </label>
                  <MoneyInput
                    aria-invalid={Boolean(invalidPrice)}
                    className="input"
                    disabled={!line.product || pending}
                    fractionDigits={0}
                    id={priceId}
                    onValueChange={(price) => updateLine(line.id, { price })}
                    placeholder="Nhập giá"
                    value={line.price}
                  />
                  {invalidPrice ? <small className="text-error-text">{invalidPrice}</small> : null}
                </div>
              ) : null}
              <label className="field min-w-0">
                Ghi chú dòng
                <input
                  className="input"
                  disabled={pending}
                  maxLength={2000}
                  onChange={(event) => updateLine(line.id, { note: event.target.value })}
                  placeholder="Tùy chọn"
                  value={line.note}
                />
              </label>
            </div>
            {!requestingInbound ? (
              <p className="text-right text-sm text-muted">
                Thành tiền{' '}
                <strong className="tabular-nums text-foreground">
                  {moneyText((Number(line.quantity) || 0) * (Number(line.price) || 0))}
                </strong>
              </p>
            ) : null}
          </div>
        );
      })}
      {!requestingInbound ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3">
          <span className="text-sm text-muted">Tổng giá trị phiếu</span>
          <strong className="tabular-nums">{moneyText(total)}</strong>
        </div>
      ) : null}
    </section>
  );
}

export function TransferForm({
  locations,
  currentLocation,
  scope,
  pending,
  error,
  onClose,
  onClearError,
  onSubmit,
}: {
  locations: TransferLocation[];
  currentLocation?: TransferLocation;
  scope: string;
  pending: boolean;
  error?: string;
  onClose: () => void;
  onClearError: () => void;
  onSubmit: (draft: TransferDraft) => void;
}) {
  const [kind, setKind] = useState<TransferDraft['kind']>('OUTBOUND');
  const [sourceChoice, setSource] = useState('');
  const [targetChoice, setTarget] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<TransferLine[]>([blankTransferLine('new')]);
  const currentId = currentLocation?.id;
  const requestingInbound = kind === 'INBOUND';
  const source = !requestingInbound && currentId ? currentId : sourceChoice;
  const target = requestingInbound && currentId ? currentId : targetChoice;
  const active = locations.filter((location) => location.status === 'ACTIVE');
  const sources = active.filter(
    (location) => location.id !== target && (requestingInbound || location.canSend),
  );
  const targets = active.filter(
    (location) =>
      location.id !== source &&
      (requestingInbound ? location.canSend : !currentId || location.type === 'branch'),
  );
  const label = transferRequestNames[kind];
  const canSubmit =
    !pending &&
    sources.some((location) => location.id === source) &&
    targets.some((location) => location.id === target) &&
    validTransferLines(lines, requestingInbound);

  function changeKind(next: TransferDraft['kind']) {
    setKind(next);
    setSource('');
    setTarget('');
    setLines([blankTransferLine('new')]);
    onClearError();
  }

  return (
    <Modal
      className="sm:max-w-4xl!"
      closeDisabled={pending}
      onClose={() => {
        if (!pending) {
          onClose();
        }
      }}
      open
      title="Tạo yêu cầu chuyển kho"
    >
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();

          if (canSubmit) {
            onSubmit({
              kind,
              sourceWarehouseId: source,
              targetWarehouseId: target,
              note: note.trim() || undefined,
              items: transferItemPayload(lines, requestingInbound),
            });
          }
        }}
      >
        <fieldset
          className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface-overlay p-1 sm:ml-auto sm:w-fit"
          disabled={pending}
        >
          <legend className="sr-only">Loại phiếu</legend>
          {(['OUTBOUND', 'INBOUND'] as const).map((option) => (
            <label className="cursor-pointer" key={option}>
              <input
                className="peer sr-only"
                type="radio"
                name="transfer-kind"
                checked={kind === option}
                onChange={() => changeKind(option)}
              />
              <span className="grid min-h-10 place-items-center rounded-lg px-2 py-1 text-center text-sm font-medium text-muted peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-primary sm:px-4">
                {transferRequestNames[option]}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className={`field min-w-0 ${requestingInbound ? 'order-2' : ''}`}>
            <span>
              Kho / Chi nhánh gửi
              <RequiredMark />
            </span>
            <SearchFilter
              ariaLabel="Kho / Chi nhánh gửi"
              required
              disabled={pending || Boolean(!requestingInbound && currentId)}
              onChange={(value) => {
                if (value === source) {
                  return;
                }

                setSource(value);

                if (value === target) {
                  setTarget('');
                }

                setLines([blankTransferLine('new')]);
              }}
              options={locationOptions(sources, 'Chọn nơi gửi')}
              triggerClassName="ikiot-filter w-full!"
              value={source}
            />
          </div>
          <div className="field min-w-0">
            <span>
              Kho / Chi nhánh nhận
              <RequiredMark />
            </span>
            <SearchFilter
              ariaLabel="Kho / Chi nhánh nhận"
              required
              disabled={
                pending ||
                Boolean(requestingInbound && currentId) ||
                (!requestingInbound && !source)
              }
              onChange={(value) => {
                setTarget(value);

                if (requestingInbound && value !== target) {
                  setLines([blankTransferLine('new')]);
                }
              }}
              options={locationOptions(targets, 'Chọn nơi nhận')}
              triggerClassName="ikiot-filter w-full!"
              value={target}
            />
            {source && !targets.length ? (
              <small className="text-muted">Chưa có nơi nhận phù hợp.</small>
            ) : null}
          </div>
        </div>
        {requestingInbound ? (
          <p className="text-sm text-muted">Nơi gửi sẽ xác định giá chuyển khi soạn phiếu.</p>
        ) : null}
        <label className="field">
          Ghi chú phiếu
          <textarea
            className="input min-h-16"
            disabled={pending}
            maxLength={2000}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Tùy chọn"
            value={note}
          />
        </label>
        <TransferLineFields
          key={kind + ':' + source + ':' + (requestingInbound ? target : '')}
          inboundTarget={requestingInbound ? target : undefined}
          lines={lines}
          onChange={setLines}
          pending={pending}
          requestingInbound={requestingInbound}
          scope={scope}
          source={source}
        />
        {error ? (
          <p className="error-block" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" disabled={pending} onClick={onClose} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" disabled={!canSubmit} type="submit">
            {pending ? 'Đang tạo…' : `Tạo ${label.toLocaleLowerCase('vi')}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
