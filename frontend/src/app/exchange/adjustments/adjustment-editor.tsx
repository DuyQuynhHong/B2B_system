import { CatalogItemLabel } from '@/features/catalog/catalog-image';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CircleCheck, CircleX, Plus, Search, Trash2 } from 'lucide-react';
import { useDeferredValue, useState } from 'react';

import { QuantityInput } from '@/components/ui/quantity-input';
import { SearchFilter } from '@/components/ui/search-filter';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';

import {
  delta,
  quantity,
  stockQuery,
  validQuantity,
  type AdjustmentDetail,
  type AdjustmentUpdate,
} from './adjustment-data';
import styles from './adjustments.module.css';

interface EditLine {
  key: string;
  product: RetailRecord | null;
  actual: string | null;
  systemQuantity?: string;
  note: string;
}

interface AdjustmentEditorProps {
  detail: AdjustmentDetail;
  warehouseId: string;
  pending: boolean;
  onSave: (update: AdjustmentUpdate) => void;
  onApprove?: () => void;
  onCancel?: () => void;
}

function initialLines(items: AdjustmentDetail['items']): EditLine[] {
  return items.map((item) => ({
    key: item.id,
    product: {
      id: item.productId,
      name: item.product?.name ?? 'Hàng hóa',
      sku: item.product?.sku,
      imageUrl: item.product?.imageUrl,
    },
    actual: item.actualQuantity,
    systemQuantity: item.systemQuantity,
    note: item.note ?? '',
  }));
}

function newLine(product: RetailRecord | null = null): EditLine {
  return { key: crypto.randomUUID(), product, actual: null, note: '' };
}

function productLabel(product: RetailRecord) {
  return [product.name, product.sku].filter(Boolean).join(' · ');
}

export function AdjustmentEditor({
  detail,
  warehouseId,
  pending,
  onSave,
  onApprove,
  onCancel,
}: AdjustmentEditorProps) {
  const [lines, setLines] = useState(() => initialLines(detail.items));
  const [search, setSearch] = useState('');
  const keyword = useDeferredValue(search.trim());
  const products = useQuery({
    queryKey: ['stock-adjustment-products', keyword],
    queryFn: () => listResource('products', { limit: 30, keyword }),
  });
  const inventories = useQueries({
    queries: lines.map((line) => stockQuery(warehouseId, line.product?.id)),
  });
  const selected = new Set(lines.flatMap((line) => (line.product ? [line.product.id] : [])));
  const options = (products.data?.data ?? []).filter((product) => !selected.has(product.id));
  const rows = lines.map((line, index) => {
    const live = inventories[index];
    const actual = line.actual ?? live?.data ?? '';
    const stock = live?.data ?? line.systemQuantity ?? '0';
    const difference = Math.round((Number(actual || 0) - Number(stock)) * 1000) / 1000;

    return {
      ...line,
      actual,
      stock,
      difference: actual && Number.isFinite(difference) ? difference : 0,
      invalid: Boolean(
        line.product && (line.actual !== null || live?.isSuccess) && !validQuantity(actual),
      ),
      live,
    };
  });
  const total = rows.reduce((sum, line) => sum + line.difference, 0);
  const dirty =
    lines.length !== detail.items.length ||
    lines.some((line, index) => {
      const saved = detail.items[index];

      return (
        !saved ||
        line.product?.id !== saved.productId ||
        line.actual !== saved.actualQuantity ||
        line.note !== (saved.note ?? '')
      );
    });
  const canSave =
    !pending &&
    rows.length > 0 &&
    rows.every(
      (row) =>
        row.product && validQuantity(row.actual) && row.live?.isSuccess && !row.live.isFetching,
    );

  function updateLine(key: string, update: Partial<EditLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...update } : line)),
    );
  }

  function selectProduct(line: EditLine, product: RetailRecord) {
    if (line.product?.id !== product.id) {
      updateLine(line.key, { product, actual: null, systemQuantity: undefined });
    }
  }

  function addProduct(product: RetailRecord) {
    const blank = lines.find((line) => !line.product);

    if (blank) {
      selectProduct(blank, product);
    } else {
      setLines((current) => [...current, newLine(product)]);
    }

    setSearch('');
  }

  function save() {
    if (!canSave) {
      return;
    }

    onSave({
      version: detail.version,
      items: rows.map((line) => ({
        productId: line.product!.id,
        actualQuantity: line.actual,
        note: line.note.trim() || undefined,
      })),
    });
  }

  return (
    <>
      <label className={styles.search}>
        <Search aria-hidden="true" size={16} />
        <input
          aria-label="Tìm hàng tại kho / chi nhánh đang điều chỉnh"
          disabled={pending}
          maxLength={200}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm hàng tại kho / chi nhánh đang điều chỉnh..."
          type="search"
          value={search}
        />
      </label>
      {keyword ? (
        <div aria-live="polite" className={styles.results}>
          {products.isFetching ? <p>Đang tìm hàng hóa…</p> : null}
          {!products.isFetching && options.length
            ? options.map((product) => (
                <button
                  disabled={
                    pending || (lines.length >= 200 && !lines.some((line) => !line.product))
                  }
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
            : null}
          {!products.isFetching && !products.isError && !options.length ? (
            <p>Không có hàng hóa phù hợp.</p>
          ) : null}
        </div>
      ) : null}
      {products.isError ? (
        <p className={styles.error} role="alert">
          {products.error.message}
        </p>
      ) : null}
      <div className={`${styles.itemTable} ${styles.editTable}`}>
        <table>
          <thead>
            <tr>
              <th scope="col">Hàng hóa</th>
              <th scope="col">Tồn HT</th>
              <th scope="col">Tồn thực tế</th>
              <th scope="col">Chênh lệch</th>
              <th scope="col">Ghi chú dòng</th>
              <th scope="col">
                <span className="sr-only">Thao tác</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((line, index) => {
              const lineOptions = line.product ? [line.product, ...options] : options;

              return (
                <tr key={line.key}>
                  <td>
                    <SearchFilter
                      ariaLabel={`Hàng hóa dòng ${index + 1}`}
                      disabled={pending || lineOptions.length === 0}
                      onChange={(id) => {
                        const product = lineOptions.find((entry) => entry.id === id);

                        if (product) {
                          selectProduct(line, product);
                        }
                      }}
                      options={lineOptions.map((product) => ({
                        value: product.id,
                        label: productLabel(product),
                      }))}
                      triggerClassName={`ikiot-filter ${styles.editProduct}`}
                      triggerLabel={
                        line.product ? String(line.product.name ?? 'Hàng hóa') : 'Chọn mặt hàng'
                      }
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
                  </td>
                  <td>{quantity(line.stock)}</td>
                  <td>
                    <QuantityInput
                      aria-invalid={line.invalid}
                      aria-label={`Tồn thực tế dòng ${index + 1}`}

                      disabled={pending || !line.product}
                      min="1"
                      onValueChange={(value) => updateLine(line.key, { actual: value })}
                      step="1"

                      value={line.actual}
                    />
                    {line.invalid ? (
                      <small className={styles.error}>Nhập số nguyên lớn hơn 0.</small>
                    ) : null}
                    {line.live?.isError ? (
                      <small className={styles.error} role="alert">
                        {line.live.error.message}
                      </small>
                    ) : null}
                  </td>
                  <td>
                    <span className={styles.delta} data-sign={Math.sign(line.difference)}>
                      {delta(line.difference)}
                    </span>
                  </td>
                  <td>
                    <input
                      aria-label={`Ghi chú dòng ${index + 1}`}
                      className="input"
                      disabled={pending}
                      maxLength={2000}
                      onChange={(event) => updateLine(line.key, { note: event.target.value })}
                      placeholder="Ghi chú"
                      value={line.note}
                    />
                  </td>
                  <td>
                    <button
                      aria-label={`Xóa dòng ${index + 1}`}
                      className={styles.remove}
                      disabled={pending || lines.length <= 1}
                      onClick={() =>
                        setLines((current) => current.filter((entry) => entry.key !== line.key))
                      }
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={15} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={3} scope="row">
                Tổng thay đổi
              </th>
              <td>
                <span className={styles.delta} data-sign={Math.sign(total)}>
                  {delta(total)}
                </span>
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className={styles.actions}>
        <button
          className={styles.secondary}
          disabled={pending || lines.length >= 200}
          onClick={() => setLines((current) => [...current, newLine()])}
          type="button"
        >
          <Plus aria-hidden="true" size={15} /> Thêm mặt hàng
        </button>
      </div>
      <button className={styles.primary} disabled={!canSave} onClick={save} type="button">
        Lưu chi tiết kiểm kê
      </button>
      <div className={styles.reviewActions}>
        {onApprove ? (
          <button
            className={styles.primary}
            disabled={pending || dirty || !detail.items.length}
            onClick={onApprove}
            type="button"
          >
            <CircleCheck aria-hidden="true" size={16} /> Duyệt điều chỉnh
          </button>
        ) : null}
        {onCancel ? (
          <button className={styles.secondary} disabled={pending} onClick={onCancel} type="button">
            <CircleX aria-hidden="true" size={16} /> Hủy phiếu
          </button>
        ) : null}
      </div>
      <small>{dirty ? 'Lưu chi tiết kiểm kê trước khi duyệt.' : 'Phiếu đang chờ duyệt.'}</small>
    </>
  );
}
