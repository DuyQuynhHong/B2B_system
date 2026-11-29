import { CatalogItemLabel } from '@/features/catalog/catalog-image';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CircleCheck, Plus, Search, Trash2 } from 'lucide-react';
import { useDeferredValue, useState, type FormEvent } from 'react';

import { QuantityInput } from '@/components/ui/quantity-input';
import { Modal } from '@/components/ui/modal';
import { SearchFilter } from '@/components/ui/search-filter';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';

import {
  delta,
  locationOption,
  quantity,
  stockQuery,
  validQuantity,
  type AdjustmentDraft,
} from './adjustment-data';
import styles from './adjustments.module.css';

interface DraftLine {
  id: string;
  product: RetailRecord | null;
  actualQuantity: string | null;
  note: string;
}

interface AdjustmentFormProps {
  branches: RetailRecord[];
  locations: RetailRecord[];
  error?: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (draft: AdjustmentDraft) => void;
}

function newLine(id = 'first'): DraftLine {
  return { id, product: null, actualQuantity: null, note: '' };
}

function productLabel(product: RetailRecord) {
  return [product.name, product.sku].filter(Boolean).join(' · ');
}

export function AdjustmentForm({
  branches,
  locations,
  error,
  pending,
  onClose,
  onSubmit,
}: AdjustmentFormProps) {
  const [location, setLocation] = useState('');
  const [branchWarehouse, setBranchWarehouse] = useState('');
  const [reason, setReason] = useState('');
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState(() => [newLine()]);
  const [locationType, locationId] = location.split(':');
  const branchLocations =
    locationType === 'branch'
      ? locations.filter((warehouse) => warehouse.branchId === locationId)
      : [];
  const warehouseId =
    locationType === 'branch'
      ? branchLocations.length === 1
        ? branchLocations[0]?.id
        : branchWarehouse
      : locationId;
  const availableBranchIds = new Set(locations.map((warehouse) => warehouse.branchId));
  const locationOptions = [
    ...locations.map((warehouse) => locationOption(warehouse, 'warehouse')),
    ...branches
      .filter((branch) => availableBranchIds.has(branch.id))
      .map((branch) => locationOption(branch, 'branch')),
  ];
  const term = useDeferredValue(search.trim());
  const products = useQuery({
    queryKey: ['stock-adjustment-products', term],
    queryFn: () => listResource('products', { limit: 30, keyword: term }),
    enabled: Boolean(warehouseId),
  });
  const inventories = useQueries({
    queries: lines.map((line) => stockQuery(warehouseId, line.product?.id)),
  });
  const selected = new Set(lines.flatMap((line) => (line.product ? [line.product.id] : [])));
  const options = (products.data?.data ?? []).filter((product) => !selected.has(product.id));
  const actualCounts = lines.map(
    (line, index) => line.actualQuantity ?? (line.product ? (inventories[index]?.data ?? '') : '1'),
  );
  const canSubmit = Boolean(
    warehouseId &&
    !pending &&
    lines.every(
      (line, index) =>
        line.product &&
        validQuantity(actualCounts[index] ?? '') &&
        inventories[index]?.isSuccess &&
        !inventories[index]?.isFetching,
    ),
  );

  function resetCounts() {
    setLines((current) => current.map((line) => ({ ...line, actualQuantity: null })));
  }

  function updateLine(id: string, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function addProduct(product: RetailRecord) {
    setLines((current) => {
      const blank = current.find((line) => !line.product);

      if (blank) {
        return current.map((line) =>
          line.id === blank.id ? { ...line, product, actualQuantity: null } : line,
        );
      }

      return [...current, { ...newLine(crypto.randomUUID()), product }];
    });
    setSearch('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSubmit || !warehouseId) {
      return;
    }

    onSubmit({
      warehouseId,
      adjustmentBranchId: locationType === 'branch' ? locationId : undefined,
      reason: reason.trim() || undefined,
      items: lines.map((line, index) => ({
        productId: line.product!.id,
        actualQuantity: actualCounts[index]!,
        note: line.note.trim() || undefined,
      })),
    });
  }

  return (
    <Modal
      className={styles.modal}
      onClose={() => !pending && onClose()}
      open
      title="Điều chỉnh tồn kho"
    >
      <form className={styles.form} onSubmit={submit}>
        <fieldset className={styles.formBody} disabled={pending}>
          <div className={styles.field}>
            <span>
              Kho / Chi nhánh điều chỉnh <b>*</b>
            </span>
            <SearchFilter
              ariaLabel="Kho / Chi nhánh điều chỉnh"
              disabled={!locationOptions.length}
              onChange={(value) => {
                if (value !== location) {
                  setLocation(value);
                  setBranchWarehouse('');
                  resetCounts();
                }
              }}
              options={locationOptions}
              triggerClassName={`ikiot-filter ${styles.locationPicker}`}
              triggerLabel={
                locationOptions.find((option) => option.value === location)?.label ??
                'Chọn kho / chi nhánh'
              }
              value={location}
            />
          </div>
          {branchLocations.length > 1 ? (
            <label className={styles.field}>
              <span>
                Kho thuộc chi nhánh <b>*</b>
              </span>
              <select
                className="input"
                onChange={(event) => {
                  setBranchWarehouse(event.target.value);
                  resetCounts();
                }}
                required
                value={branchWarehouse}
              >
                <option value="">Chọn kho</option>
                {branchLocations.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {String(warehouse.name ?? 'Kho')}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className={styles.field}>
            <span>Lý do điều chỉnh</span>
            <textarea
              className="input"
              maxLength={2000}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Lý do điều chỉnh (tùy chọn)"
              rows={2}
              value={reason}
            />
          </label>
          <div className={styles.formHeading}>
            <strong>Danh sách mặt hàng</strong>
            <button
              className={styles.secondary}
              disabled={lines.length >= 200}
              onClick={() => setLines((current) => [...current, newLine(crypto.randomUUID())])}
              type="button"
            >
              <Plus aria-hidden="true" size={15} />
              Thêm dòng
            </button>
          </div>
          <label className={styles.search}>
            <Search aria-hidden="true" size={16} />
            <input
              aria-label="Tìm hàng hóa"
              disabled={!warehouseId}
              maxLength={200}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={warehouseId ? 'Tìm theo tên, mã, SKU...' : 'Chọn kho / chi nhánh trước'}
              type="search"
              value={search}
            />
          </label>
          {term ? (
            <div className={styles.results} aria-live="polite">
              {products.isFetching ? (
                <p>Đang tìm hàng hóa…</p>
              ) : options.length ? (
                options.map((product) => (
                  <button
                    disabled={lines.length >= 200 && lines.every((line) => line.product)}
                    key={product.id}
                    onClick={() => addProduct(product)}
                    type="button"
                  >
                    <span className={styles.product}>
                      <CatalogItemLabel
                        size={28}
                        imageUrl={product.imageUrl}
                        name={String(product.name ?? 'Hàng hóa')}
                        detail={product.sku ? <>SKU: {String(product.sku)}</> : undefined}
                      />
                    </span>
                  </button>
                ))
              ) : (
                <p>Không có hàng hóa phù hợp.</p>
              )}
            </div>
          ) : null}
          {products.isError ? (
            <p role="alert" className={styles.error}>
              {products.error.message}
            </p>
          ) : null}
          {lines.map((line, index) => {
            const inventory = inventories[index];
            const stock = inventory?.data;
            const baseline = line.product ? stock : '0';
            const actual = actualCounts[index] ?? '';
            const invalid = baseline !== undefined && !validQuantity(actual);
            const difference =
              baseline !== undefined && actual !== '' && Number.isFinite(Number(actual))
                ? Math.round((Number(actual) - Number(baseline)) * 1000) / 1000
                : null;
            const lineOptions = line.product ? [line.product, ...options] : options;

            return (
              <div className={styles.line} key={line.id}>
                <div className={styles.productRow}>
                  <div className={styles.field}>
                    <span>
                      Hàng hóa <b>*</b>
                    </span>
                    <SearchFilter
                      ariaLabel={`Hàng hóa dòng ${index + 1}`}
                      disabled={!warehouseId || lineOptions.length === 0}
                      onChange={(id) => {
                        if (id !== line.product?.id) {
                          updateLine(line.id, {
                            product: lineOptions.find((entry) => entry.id === id) ?? null,
                            actualQuantity: null,
                          });
                        }
                      }}
                      options={lineOptions.map((product) => ({
                        value: product.id,
                        label: productLabel(product),
                      }))}
                      triggerClassName={`ikiot-filter ${styles.productPicker}`}
                      triggerLabel={line.product ? productLabel(line.product) : 'Chọn hàng hóa'}
                      triggerContent={
                        line.product ? (
                          <span className={styles.product}>
                            <CatalogItemLabel
                              imageUrl={line.product.imageUrl}
                              name={String(line.product.name ?? 'Hàng hóa')}
                              detail={
                                line.product.sku ? <>SKU: {String(line.product.sku)}</> : undefined
                              }
                            />
                          </span>
                        ) : undefined
                      }
                      value={line.product?.id ?? ''}
                    />
                  </div>
                  <button
                    aria-label={`Xóa dòng ${index + 1}`}
                    className={styles.remove}
                    disabled={lines.length === 1 && !line.product}
                    onClick={() =>
                      setLines((current) =>
                        current.length === 1
                          ? [newLine(line.id)]
                          : current.filter((entry) => entry.id !== line.id),
                      )
                    }
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={15} />
                  </button>
                </div>
                <div className={styles.quantityGrid}>
                  <div className={styles.field}>
                    <label htmlFor={`adjustment-count-${line.id}`}>
                      Tồn thực tế <b>*</b>
                    </label>
                    <QuantityInput
                      aria-invalid={invalid}
                      disabled={Boolean(line.product && stock === undefined)}
                      id={`adjustment-count-${line.id}`}
                      min="1"
                      onValueChange={(value) => updateLine(line.id, { actualQuantity: value })}
                      required
                      step="1"

                      value={actual}
                    />
                  </div>
                  <div className={styles.field}>
                    <span>Chênh lệch</span>
                    <output className={styles.delta} data-sign={Math.sign(difference ?? 0)}>
                      {difference === null ? '—' : delta(difference)}
                    </output>
                    {stock !== undefined ? <small>Tồn hiện tại: {quantity(stock)}</small> : null}
                    {line.product && inventory?.isPending ? <small>Đang lấy tồn kho…</small> : null}
                    {inventory?.isError ? (
                      <small className={styles.error} role="alert">
                        {inventory.error.message}
                      </small>
                    ) : null}
                  </div>
                </div>
                {invalid ? (
                  <p className={styles.error}>Tồn thực tế phải là số nguyên lớn hơn 0.</p>
                ) : null}
                <label className={styles.field}>
                  <span>Ghi chú dòng</span>
                  <input
                    className="input"
                    maxLength={2000}
                    onChange={(event) => updateLine(line.id, { note: event.target.value })}
                    placeholder="Tùy chọn"
                    value={line.note}
                  />
                </label>
              </div>
            );
          })}
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
        </fieldset>
        <footer className={styles.formFooter}>
          <button className={styles.secondary} disabled={pending} onClick={onClose} type="button">
            Hủy
          </button>
          <button className={styles.primary} disabled={!canSubmit} type="submit">
            <CircleCheck aria-hidden="true" size={16} />
            {pending ? 'Đang tạo phiếu…' : 'Tạo phiếu kiểm kê'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
