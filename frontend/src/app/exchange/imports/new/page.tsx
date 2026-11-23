'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ChevronDown, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { Toast } from '@/components/ui/toast';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { createResource, listResource, type RetailRecord } from '@/features/workspace/retail.api';

import styles from './imports-new.module.css';

interface ImportLine {
  id: string;
  productId: string;
  quantity: string;
  unitPrice: string;
  note: string;
}

function recordLabel(record: RetailRecord): string {
  return String(record.name ?? record.code ?? record.id);
}

function productSku(product: RetailRecord): string {
  return String(product.sku ?? product.code ?? '—');
}

function money(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

function lineTotal(line: ImportLine): number {
  return Math.max(0, Number(line.quantity) || 0) * Math.max(0, Number(line.unitPrice) || 0);
}

export default function CreateExchangeImportPage() {
  const router = useRouter();
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const permissions = user?.permissions ?? [];
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [note, setNote] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [lines, setLines] = useState<ImportLine[]>([]);
  const [openProductLineId, setOpenProductLineId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeout = window.setTimeout(() => setToast(''), 3500);

    return () => window.clearTimeout(timeout);
  }, [toast]);

  const suppliers = useQuery({
    queryKey: ['lookup', 'suppliers', user?.businessId],
    queryFn: () => listResource('suppliers', { limit: 100 }),
    enabled: permissions.includes('suppliers.read'),
  });
  const warehouses = useQuery({
    queryKey: ['lookup', 'warehouses', user?.businessId],
    queryFn: () => listResource('warehouses', { limit: 100 }),
    enabled: permissions.includes('warehouses.read'),
  });
  const products = useQuery({
    queryKey: ['lookup', 'products', user?.businessId, productQuery],
    queryFn: () =>
      listResource('products', {
        keyword: productQuery.trim() || undefined,
        limit: 100,
      }),
    enabled: permissions.includes('products.read'),
  });

  const filteredProducts = useMemo(() => {
    const query = productQuery.trim().toLocaleLowerCase('vi');

    if (!query) {
      return [];
    }

    return (products.data?.data ?? []).filter((product) =>
      [recordLabel(product), productSku(product), String(product.id)]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(query),
    );
  }, [productQuery, products.data?.data]);

  const total = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const allLinesValid =
    lines.length > 0 &&
    lines.every(
      (line) => Boolean(line.productId) && Number(line.quantity) > 0 && Number(line.unitPrice) > 0,
    );
  const create = useMutation({
    mutationFn: () =>
      createResource('purchases', {
        supplierId,
        warehouseId,
        note: note.trim() || undefined,
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          note: line.note || undefined,
        })),
      }),
    onSuccess: async () => {
      setToast('Tạo đơn nhập hàng thành công.');
      await client.invalidateQueries({ queryKey: ['purchases'] });
      await client.invalidateQueries({ queryKey: ['inventory'] });
      window.setTimeout(() => router.push('/procurement/orders'), 2000);
    },
  });
  const canSubmit = Boolean(supplierId && warehouseId && allLinesValid && !create.isPending);

  const updateLine = (id: string, changes: Partial<ImportLine>) => {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...changes } : line)));
  };

  const addEmptyLine = () => {
    setLines((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        productId: '',
        quantity: '1',
        unitPrice: '',
        note: '',
      },
    ]);
    setSubmitted(false);
  };

  const selectProduct = (line: ImportLine, product: RetailRecord) => {
    updateLine(line.id, {
      productId: product.id,
      unitPrice: String(product.purchasePrice ?? '0'),
    });
    setOpenProductLineId(null);
  };

  const selectedProductIds = new Set(lines.map((line) => line.productId).filter(Boolean));

  const submit = () => {
    setSubmitted(true);

    if (!supplierId || !warehouseId || !allLinesValid || create.isPending) {
      return;
    }

    create.mutate();
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tạo đơn nhập hàng">
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
      <div className={styles.page}>
        <nav aria-label="Đường dẫn" className={styles.breadcrumb}>
          <Link href="/">Trang chủ</Link>
          <ChevronRight aria-hidden="true" />
          <span>Giao dịch</span>
          <ChevronRight aria-hidden="true" />
          <Link href="/procurement/orders">Nhập hàng</Link>
          <ChevronRight aria-hidden="true" />
          <strong>Tạo mới</strong>
        </nav>

        <header className={styles.heading}>
          <h1>Tạo đơn nhập hàng</h1>
          <p>Mua hàng từ nhà cung cấp. Tồn kho chỉ tăng khi nhận hàng.</p>
        </header>

        <section aria-label="Thông tin đơn nhập" className={styles.formCard}>
          <div className={styles.formBody}>
            <div className={styles.topFields}>
              <div className={styles.field}>
                <label htmlFor="import-supplier">
                  Nhà cung cấp <span>*</span>
                </label>
                <select
                  aria-invalid={submitted && !supplierId}
                  className={submitted && !supplierId ? styles.invalidInput : undefined}
                  id="import-supplier"
                  onChange={(event) => setSupplierId(event.target.value)}
                  value={supplierId}
                >
                  <option value="">Chọn nhà cung cấp</option>
                  {(suppliers.data?.data ?? []).map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {recordLabel(supplier)}
                    </option>
                  ))}
                </select>
                {submitted && !supplierId ? (
                  <small className={styles.errorText}>Vui lòng chọn nhà cung cấp</small>
                ) : null}
              </div>

              <div className={styles.field}>
                <label htmlFor="import-warehouse">
                  Kho nhận <span>*</span>
                </label>
                <select
                  aria-invalid={submitted && !warehouseId}
                  className={submitted && !warehouseId ? styles.invalidInput : undefined}
                  id="import-warehouse"
                  onChange={(event) => setWarehouseId(event.target.value)}
                  value={warehouseId}
                >
                  <option value="">Chọn kho nhận</option>
                  {(warehouses.data?.data ?? []).map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {recordLabel(warehouse)}
                    </option>
                  ))}
                </select>
                {submitted && !warehouseId ? (
                  <small className={styles.errorText}>Vui lòng chọn kho nhận</small>
                ) : null}
              </div>
            </div>

            <div className={`${styles.field} ${styles.orderNote}`}>
              <label htmlFor="import-note">Ghi chú đơn</label>
              <textarea
                id="import-note"
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ghi chú cho cả phiếu nhập (tùy chọn)"
                rows={2}
                value={note}
              />
            </div>

            <div className={styles.divider} />

            <div className={styles.searchSection}>
              <label htmlFor="import-product-search">Tìm hàng</label>
              <div className={styles.searchBox}>
                <Search aria-hidden="true" />
                <input
                  autoComplete="off"
                  id="import-product-search"
                  onChange={(event) => setProductQuery(event.target.value)}
                  placeholder="Tìm theo tên, mã, SKU (toàn catalog)..."
                  value={productQuery}
                />
              </div>
              {productQuery.trim() ? (
                <div className={styles.searchResults} role="listbox" aria-label="Sản phẩm">
                  {products.isPending ? (
                    <p className={styles.searchMessage}>Đang tải hàng hóa...</p>
                  ) : null}
                  {products.isError ? (
                    <p className={styles.searchMessage} role="alert">
                      Không thể tải danh sách hàng hóa.
                    </p>
                  ) : null}
                  {products.isSuccess && filteredProducts.length === 0 ? (
                    <p className={styles.searchMessage}>Không tìm thấy hàng hóa phù hợp.</p>
                  ) : null}
                  {filteredProducts.map((product) => {
                    const alreadyAdded = selectedProductIds.has(product.id);

                    return (
                      <button
                        aria-disabled={alreadyAdded}
                        className={styles.productResult}
                        key={product.id}
                        onClick={() => {
                          if (alreadyAdded) {
                            return;
                          }

                          const emptyLine = lines.find((line) => !line.productId);

                          if (emptyLine) {
                            selectProduct(emptyLine, product);
                          } else {
                            const line: ImportLine = {
                              id: crypto.randomUUID(),
                              productId: product.id,
                              quantity: '1',
                              unitPrice: String(product.purchasePrice ?? '0'),
                              note: '',
                            };

                            setLines((current) => [...current, line]);
                          }

                          setProductQuery('');
                          setSubmitted(false);
                        }}
                        role="option"
                        type="button"
                      >
                        <span className={styles.productThumb} aria-hidden="true">
                          <span />
                        </span>
                        <span className={styles.productCopy}>
                          <strong>{recordLabel(product)}</strong>
                          <small>
                            SKU: {productSku(product)} <i>·</i> Giá bán:{' '}
                            {money(Number(product.salePrice ?? product.sellingPrice ?? 0))}
                            {alreadyAdded ? <i> · Đã thêm</i> : null}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className={styles.selectedHeader}>
              <h2>Hàng đã chọn ({lines.length})</h2>
              <button className={styles.addLineButton} onClick={addEmptyLine} type="button">
                <Plus aria-hidden="true" />
                Thêm dòng trống
              </button>
            </div>

            {lines.length ? (
              <div className={styles.lines}>
                {lines.map((line, index) => {
                  const product = products.data?.data.find((item) => item.id === line.productId);
                  const invalidProduct = submitted && !line.productId;
                  const invalidPrice = submitted && Number(line.unitPrice) <= 0;

                  return (
                    <article className={styles.lineCard} key={line.id}>
                      <div className={styles.lineTitle}>
                        <span>Dòng {index + 1}</span>
                        <button
                          aria-label={`Xóa dòng ${index + 1}`}
                          className={styles.deleteButton}
                          onClick={() =>
                            setLines((current) => current.filter((item) => item.id !== line.id))
                          }
                          type="button"
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>

                      <div className={styles.field}>
                        <label htmlFor={`import-line-product-${line.id}`}>
                          Hàng hóa <span>*</span>
                        </label>
                        <div className={styles.productPicker}>
                          <button
                            aria-expanded={openProductLineId === line.id}
                            aria-invalid={invalidProduct}
                            aria-label="Chọn hàng hóa"
                            className={`${styles.productSelect} ${invalidProduct ? styles.invalidInput : ''}`}
                            id={`import-line-product-${line.id}`}
                            onClick={() =>
                              setOpenProductLineId((current) =>
                                current === line.id ? null : line.id,
                              )
                            }
                            type="button"
                          >
                            {product ? (
                              <span className={styles.productChosen}>
                                <span className={styles.productThumb} aria-hidden="true">
                                  <span />
                                </span>
                                <span className={styles.productCopy}>
                                  <strong>{recordLabel(product)}</strong>
                                  <small>
                                    SKU: {productSku(product)} <i>·</i> Giá bán:{' '}
                                    {money(Number(product.salePrice ?? product.sellingPrice ?? 0))}
                                  </small>
                                </span>
                              </span>
                            ) : (
                              <span className={styles.placeholder}>Chọn hàng hóa</span>
                            )}
                            <ChevronDown aria-hidden="true" />
                          </button>

                          {openProductLineId === line.id ? (
                            <div className={styles.productMenu} role="listbox">
                              {(products.data?.data ?? []).map((option) => {
                                const isAlreadyAdded =
                                  option.id !== line.productId && selectedProductIds.has(option.id);

                                return (
                                  <button
                                    aria-disabled={isAlreadyAdded}
                                    className={styles.productOption}
                                    key={option.id}
                                    onClick={() => {
                                      if (!isAlreadyAdded) {
                                        selectProduct(line, option);
                                        setSubmitted(false);
                                      }
                                    }}
                                    role="option"
                                    type="button"
                                  >
                                    <span className={styles.productThumb} aria-hidden="true">
                                      <span />
                                    </span>
                                    <span className={styles.productCopy}>
                                      <strong>{recordLabel(option)}</strong>
                                      <small>
                                        SKU: {productSku(option)} <i>·</i> Giá bán:{' '}
                                        {money(
                                          Number(option.salePrice ?? option.sellingPrice ?? 0),
                                        )}
                                      </small>
                                    </span>
                                    {isAlreadyAdded ? <small>Đã thêm</small> : null}
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                        {invalidProduct ? (
                          <small className={styles.errorText}>Vui lòng chọn hàng hóa</small>
                        ) : null}
                      </div>

                      <div className={styles.lineFields}>
                        <div className={styles.field}>
                          <label htmlFor={`import-line-quantity-${line.id}`}>
                            Số lượng <span>*</span>
                          </label>
                          <input
                            id={`import-line-quantity-${line.id}`}
                            min="1"
                            onChange={(event) =>
                              updateLine(line.id, { quantity: event.target.value })
                            }
                            type="number"
                            value={line.quantity}
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor={`import-line-price-${line.id}`}>
                            Giá nhập (đ) <span>*</span>
                          </label>
                          <div className={styles.moneyInput}>
                            <input
                              aria-invalid={invalidPrice}
                              id={`import-line-price-${line.id}`}
                              min="0"
                              onChange={(event) =>
                                updateLine(line.id, { unitPrice: event.target.value })
                              }
                              placeholder="0"
                              type="number"
                              value={line.unitPrice}
                            />
                            <span>đ</span>
                          </div>
                          {invalidPrice ? (
                            <small className={styles.errorText}>Giá nhập phải &gt; 0</small>
                          ) : null}
                        </div>
                        <div className={styles.field}>
                          <label htmlFor={`import-line-note-${line.id}`}>Ghi chú dòng</label>
                          <input
                            id={`import-line-note-${line.id}`}
                            onChange={(event) => updateLine(line.id, { note: event.target.value })}
                            placeholder="Tùy chọn"
                            type="text"
                            value={line.note}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}

            {products.isError ? (
              <p className={styles.loadError} role="alert">
                Không thể tải hàng hóa. Vui lòng thử tải lại trang.
              </p>
            ) : null}

            {create.isError ? (
              <p className={styles.loadError} role="alert">
                <AlertCircle aria-hidden="true" />
                {create.error.message}
              </p>
            ) : null}

            <div aria-live="polite" className={styles.totalRow}>
              <span>Tổng giá trị đơn hàng</span>
              <strong>{money(total)}</strong>
            </div>
          </div>

          <footer className={styles.footer}>
            <button
              className={styles.cancelButton}
              onClick={() => router.push('/procurement/orders')}
              type="button"
            >
              Hủy
            </button>
            <button
              className={`${styles.submitButton} ${canSubmit ? styles.submitButtonReady : ''}`}
              disabled={create.isPending}
              onClick={submit}
              type="button"
            >
              <Plus aria-hidden="true" />
              {create.isPending ? 'Đang tạo đơn nhập hàng...' : 'Tạo đơn nhập hàng'}
            </button>
          </footer>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
