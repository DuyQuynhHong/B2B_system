'use client';

import { ChevronDown, Edit3, Filter, Plus, Search, Trash2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useMemo, useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  getResource,
  listResource,
  replaceResource,
  type RetailRecord,
  updateResource,
  updateResourceAction,
} from '@/features/workspace/retail.api';

const EMPTY_FORM = {
  name: '',
  brandId: '',
  categoryId: '',
  status: 'ACTIVE',
  purchasePrice: '',
  sellingPrice: '',
  taxRate: '0',
  barcode: '',
  warrantyMonths: '',
  description: '',
};

type ComboItem = {
  id?: string;
  productId: string;
  quantity: string;
};

type ComboDetail = RetailRecord & {
  items?: ComboItem[];
};

type ComboAttribute = {
  name: string;
  unit: string;
};

function comboName(combo: RetailRecord) {
  return String(combo.name ?? '—');
}

function comboStatus(status: unknown) {
  return status === 'INACTIVE' ? 'Ngừng kinh doanh' : 'Đang kinh doanh';
}

export default function CombosPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [openFilter, setOpenFilter] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedCombo, setSelectedCombo] = useState<{ id: string; [key: string]: unknown } | null>(
    null,
  );
  const [editorComboId, setEditorComboId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formItems, setFormItems] = useState<ComboItem[]>([]);
  const [attributes, setAttributes] = useState<ComboAttribute[]>([]);
  const [itemSearch, setItemSearch] = useState('');
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const brands = useQuery({
    queryKey: ['brands', 'combo-options'],
    queryFn: () => listResource('brands', { page: 1, limit: 100 }),
  });
  const categories = useQuery({
    queryKey: ['categories', 'combo-options'],
    queryFn: () => listResource('categories', { page: 1, limit: 100, status: 'ACTIVE' }),
  });
  const products = useQuery({
    queryKey: ['products', 'combo-items'],
    queryFn: () => listResource('products', { page: 1, limit: 100, status: 'ACTIVE' }),
  });
  const comboDetail = useQuery({
    queryKey: ['combo', selectedCombo?.id],
    queryFn: () => getResource<ComboDetail>(`/combos/${selectedCombo?.id}`),
    enabled: Boolean(selectedCombo?.id),
  });

  const combos = useQuery({
    queryKey: ['combos', keyword, statusFilter, page, pageSize],
    queryFn: () =>
      listResource('combos', {
        keyword,
        page,
        limit: pageSize,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
  });
  const archive = useMutation({
    mutationFn: (id: string) =>
      updateResourceAction(`/combos/${id}/status`, { status: 'INACTIVE' }),
    onSuccess: async () => {
      setSelectedCombo(null);
      await client.invalidateQueries({ queryKey: ['combos'] });
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        brandId: form.brandId || null,
        categoryId: form.categoryId || null,
        barcode: form.barcode.trim() || null,
        purchasePrice: purchasePriceTotal,
        sellingPrice: form.sellingPrice,
        taxRate: form.taxRate || '0',
        warrantyMonths: form.warrantyMonths ? Number(form.warrantyMonths) : 0,
        description: form.description.trim() || null,
        attributes: attributes
          .filter((attribute) => attribute.name.trim())
          .map((attribute) => ({
            name: attribute.name.trim(),
            unit: attribute.unit.trim() || null,
          })),
      };
      const combo = editorComboId
        ? await updateResource('combos', editorComboId, payload)
        : await createResource('combos', payload);

      if (combo.status !== form.status) {
        await updateResourceAction(`/combos/${combo.id}/status`, { status: form.status });
      }

      await replaceResource(`/combos/${combo.id}/items`, {
        items: formItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      });

      return combo;
    },
    onSuccess: async () => {
      setForm(EMPTY_FORM);
      setFormItems([]);
      setAttributes([]);
      setEditorComboId(null);
      setFormOpen(false);
      await client.invalidateQueries({ queryKey: ['combos'] });
      await client.invalidateQueries({ queryKey: ['combo'] });
    },
  });

  const filteredProducts = useMemo(
    () =>
      (products.data?.data ?? []).filter((product) => {
        const query = itemSearch.trim().toLowerCase();

        return (
          !query ||
          String(product.name ?? '')
            .toLowerCase()
            .includes(query) ||
          String(product.code ?? '')
            .toLowerCase()
            .includes(query) ||
          String(product.sku ?? '')
            .toLowerCase()
            .includes(query)
        );
      }),
    [itemSearch, products.data?.data],
  );

  const purchasePriceTotal = useMemo(
    () =>
      formItems
        .reduce((total, item) => {
          const product = products.data?.data.find((candidate) => candidate.id === item.productId);

          return total + Number(product?.purchasePrice ?? 0) * Number(item.quantity || 0);
        }, 0)
        .toFixed(2),
    [formItems, products.data?.data],
  );

  const openEditor = (combo?: RetailRecord) => {
    setEditorComboId(combo?.id ?? null);
    setForm(
      combo
        ? {
            name: String(combo.name ?? ''),
            brandId: String(combo.brandId ?? ''),
            categoryId: String(combo.categoryId ?? ''),
            status: String(combo.status ?? 'ACTIVE'),
            purchasePrice: String(combo.purchasePrice ?? ''),
            sellingPrice: String(combo.sellingPrice ?? ''),
            taxRate: String(combo.taxRate ?? '0'),
            barcode: String(combo.barcode ?? ''),
            warrantyMonths: String(combo.warrantyMonths ?? ''),
            description: String(combo.description ?? ''),
          }
        : EMPTY_FORM,
    );
    setFormItems(combo?.id === comboDetail.data?.id ? (comboDetail.data?.items ?? []) : []);
    setAttributes(
      combo?.attributes && Array.isArray(combo.attributes)
        ? combo.attributes.map((attribute) => ({
            name: String((attribute as Record<string, unknown>).name ?? ''),
            unit: String((attribute as Record<string, unknown>).unit ?? ''),
          }))
        : [],
    );
    setItemSearch('');
    setItemPickerOpen(false);
    setFormOpen(true);
  };

  useEffect(() => {
    if (!formOpen || !editorComboId || comboDetail.data?.id !== editorComboId) {
      return;
    }

    setFormItems(comboDetail.data.items ?? []);
  }, [comboDetail.data, editorComboId, formOpen]);

  const addItem = (productId: string) => {
    if (!productId || formItems.some((item) => item.productId === productId)) {
      return;
    }

    setFormItems((current) => [...current, { productId, quantity: '1' }]);
    setItemSearch('');
    setItemPickerOpen(false);
  };

  const removeItem = (productId: string) => {
    setFormItems((current) => current.filter((item) => item.productId !== productId));
  };

  const visibleCombos = useMemo(
    () =>
      (combos.data?.data ?? []).filter((combo) => {
        const comboStock = combo.stock ?? combo.quantity ?? combo.availableStock;
        const matchesBrand = !brandId || combo.brandId === brandId;
        const matchesCategory = !categoryId || combo.categoryId === categoryId;
        const matchesStock =
          stockFilter === 'ALL' ||
          (stockFilter === 'OUT' && Number(comboStock ?? 0) === 0) ||
          (stockFilter === 'LOW' && Number(comboStock ?? 0) > 0 && Number(comboStock) < 10);

        return matchesBrand && matchesCategory && matchesStock;
      }),
    [brandId, categoryId, combos.data?.data, stockFilter],
  );
  const brandOptions = [
    'Tất cả thương hiệu',
    ...(brands.data?.data.map((brand) => String(brand.name ?? '—')) ?? []),
  ];
  const categoryOptions = [
    'Tất cả danh mục',
    ...(categories.data?.data.map((category) => String(category.name ?? '—')) ?? []),
  ];
  const selectedBrandName =
    brands.data?.data.find((brand) => brand.id === brandId)?.name ?? 'Tất cả thương hiệu';
  const selectedCategoryName =
    categories.data?.data.find((category) => category.id === categoryId)?.name ?? 'Tất cả danh mục';
  const stockOptions = ['Tất cả', 'Hết hàng (= 0)', 'Sắp hết (< 10)'];
  const statusOptions = ['Tất cả trạng thái', 'Đang kinh doanh', 'Ngừng kinh doanh'];

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Combo">
      <div className="ikiot-inner-page staffs-page products-page combos-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          Quản lý bán hàng
          <span>›</span>
          Combo
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Combo</h1>
            <p className="text-sm text-muted">Quản lý các bộ sản phẩm bán theo giá trọn bộ</p>
          </div>
          <div className="ikiot-heading-actions record-actions">
            <button className="btn btn-primary" onClick={() => openEditor()} type="button">
              <Plus className="size-4" />
              Thêm combo
            </button>
          </div>
        </div>

        <div className="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search className="size-4" />
            <input
              aria-label="Tìm combo"
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên, mã hàng, SKU..."
              value={keyword}
            />
          </label>
          <DropdownFilter
            onChange={(value) => {
              const brand = brands.data?.data.find((item) => String(item.name ?? '—') === value);

              setBrandId(value === 'Tất cả thương hiệu' ? '' : (brand?.id ?? ''));
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 0 ? null : 0)}
            open={openFilter === 0}
            options={brandOptions}
            triggerClassName="ikiot-filter staffs-filter products-brand-filter"
            value={String(selectedBrandName)}
          />
          <DropdownFilter
            ariaLabel="Lọc theo danh mục"
            onChange={(value) => {
              const category = categories.data?.data.find(
                (item) => String(item.name ?? '—') === value,
              );

              setCategoryId(value === 'Tất cả danh mục' ? '' : (category?.id ?? ''));
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 1 ? null : 1)}
            open={openFilter === 1}
            options={categoryOptions}
            triggerClassName="ikiot-filter staffs-filter"
            value={String(selectedCategoryName)}
          />
          <DropdownFilter
            onChange={(value) => {
              setStockFilter(
                value === 'Hết hàng (= 0)' ? 'OUT' : value === 'Sắp hết (< 10)' ? 'LOW' : 'ALL',
              );
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 2 ? null : 2)}
            open={openFilter === 2}
            options={stockOptions}
            triggerClassName="ikiot-filter staffs-filter"
            value={
              stockFilter === 'OUT'
                ? stockOptions[1]
                : stockFilter === 'LOW'
                  ? stockOptions[2]
                  : 'Tồn kho'
            }
          />
          <DropdownFilter
            onChange={(value) => {
              setStatusFilter(
                value === 'Đang kinh doanh'
                  ? 'ACTIVE'
                  : value === 'Ngừng kinh doanh'
                    ? 'INACTIVE'
                    : 'ALL',
              );
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 3 ? null : 3)}
            open={openFilter === 3}
            options={statusOptions}
            triggerClassName="ikiot-filter staffs-filter"
            value={
              statusFilter === 'ACTIVE'
                ? statusOptions[1]
                : statusFilter === 'INACTIVE'
                  ? statusOptions[2]
                  : 'Trạng thái'
            }
          />
          <button className="btn staffs-filter-button" type="button">
            <Filter className="size-4" />
            Bộ lọc
          </button>
        </div>

        <section className="ikiot-report-card staffs-card products-card combos-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table products-table combos-table">
              <thead>
                <tr>
                  <th className="w-12" />
                  <th>Mã combo</th>
                  <th>Tên combo</th>
                  <th>Số sản phẩm</th>
                  <th>Giá bán</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibleCombos.map((combo) => {
                  const expanded = selectedCombo?.id === combo.id;
                  const detail = expanded ? comboDetail.data : undefined;
                  const detailItems = detail?.items ?? [];

                  return (
                    <Fragment key={combo.id}>
                      <tr onClick={() => setSelectedCombo(expanded ? null : combo)}>
                        <td />
                        <td>{String(combo.code ?? '—')}</td>
                        <td>
                          <strong>{comboName(combo)}</strong>
                        </td>
                        <td>{detail?.items?.length ?? '—'}</td>
                        <td>{Number(combo.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫</td>
                        <td>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                            {comboStatus(combo.status)}
                          </span>
                        </td>
                        <td>
                          <ChevronDown className={expanded ? 'rotate-180' : ''} />
                        </td>
                      </tr>
                      {expanded ? (
                        <tr key={`${combo.id}-detail`}>
                          <td colSpan={7}>
                            <div className="relative grid gap-4 p-4">
                              <div className="grid content-start gap-x-8 gap-y-5 pr-12 sm:grid-cols-4">
                                <span>
                                  Mã combo: <strong>{String(combo.code ?? '—')}</strong>
                                </span>
                                <span>
                                  Tên combo: <strong>{comboName(combo)}</strong>
                                </span>
                                <span>
                                  Giá bán:{' '}
                                  <strong>
                                    {Number(combo.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫
                                  </strong>
                                </span>
                                <span>
                                  Số sản phẩm: <strong>{detailItems.length}</strong>
                                </span>
                              </div>
                              <span>
                                <small className="block text-muted">Mô tả</small>
                                <strong>{String(combo.description ?? '—')}</strong>
                              </span>
                              <div className="grid gap-2">
                                <small className="text-muted">Thành phần combo</small>
                                {comboDetail.isLoading ? (
                                  <span className="text-muted">Đang tải thành phần...</span>
                                ) : detailItems.length ? (
                                  detailItems.map((item) => {
                                    const product = products.data?.data.find(
                                      (candidate) => candidate.id === item.productId,
                                    );

                                    return (
                                      <div
                                        className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                                        key={item.id ?? item.productId}
                                      >
                                        <span>
                                          <strong>{String(product?.name ?? item.productId)}</strong>
                                          <small className="block text-muted">
                                            {String(product?.code ?? '—')}
                                          </small>
                                        </span>
                                        <strong>× {item.quantity}</strong>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <span className="text-muted">Chưa có sản phẩm trong combo.</span>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                                <button
                                  className="btn btn-danger"
                                  disabled={archive.isPending}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    archive.mutate(combo.id);
                                  }}
                                  type="button"
                                >
                                  <Trash2 className="size-4" />
                                  {archive.isPending ? 'Đang xử lý...' : 'Ngừng kinh doanh'}
                                </button>
                                <button
                                  className="btn btn-primary"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openEditor(combo);
                                  }}
                                  type="button"
                                >
                                  <Edit3 className="size-4" />
                                  Chỉnh sửa
                                </button>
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
            {combos.isError ? (
              <p className="error-block" role="alert">
                {combos.error.message}
              </p>
            ) : null}
            {!visibleCombos.length && !combos.isLoading ? (
              <div className="empty-state">Chưa có combo phù hợp.</div>
            ) : null}
          </div>
        </section>
        <PaginationFooter
          isLoading={combos.isFetching}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={combos.data?.meta?.total ?? 0}
          totalLabel="combo"
          totalPages={combos.data?.meta?.totalPages ?? 1}
        />
      </div>

      <Modal
        className="sm:max-w-3xl"
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={editorComboId ? 'Chỉnh sửa combo' : 'Thêm combo mới'}
      >
        <div className="space-y-5">
          <p className="text-sm text-muted">Điền thông tin combo mới. Nhấn Lưu khi hoàn tất.</p>
          <div className="field">
            <label htmlFor="combo-name">
              Tên hàng hóa <span className="text-red-500">*</span>
            </label>
            <input
              className="input"
              id="combo-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Nhập tên hàng hóa"
              value={form.name}
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="combo-brand">Thương hiệu</label>
              <select
                className="input"
                id="combo-brand"
                onChange={(event) => setForm({ ...form, brandId: event.target.value })}
                value={form.brandId}
              >
                <option value="">Không có</option>
                {brands.data?.data.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {String(brand.name ?? '—')}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="combo-category">Danh mục</label>
              <select
                className="input"
                id="combo-category"
                onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
                value={form.categoryId}
              >
                <option value="">Chọn danh mục</option>
                {categories.data?.data.map((category) => (
                  <option key={category.id} value={category.id}>
                    {String(category.name ?? '—')}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="combo-status">Trạng thái</label>
            <select
              className="input"
              id="combo-status"
              onChange={(event) => setForm({ ...form, status: event.target.value })}
              value={form.status}
            >
              <option value="ACTIVE">Đang kinh doanh</option>
              <option value="INACTIVE">Ngừng kinh doanh</option>
            </select>
          </div>
          <div className="border-t border-border pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">
                  Thành phần combo <span className="text-red-500">*</span>
                </h3>
                <p className="text-xs text-muted">Chọn các sản phẩm và số lượng trong combo.</p>
              </div>
              <div className="relative">
                <button
                  className="btn"
                  onClick={() => setItemPickerOpen((open) => !open)}
                  type="button"
                >
                  <Plus className="size-4" />
                  Thêm món
                </button>
                {itemPickerOpen ? (
                  <div className="absolute right-0 top-full z-20 mt-2 w-[min(22rem,calc(100vw-3rem))] rounded-xl border border-border bg-background p-1 shadow-xl">
                    <label className="ikiot-search w-full">
                      <Search className="size-4" />
                      <input
                        autoFocus
                        aria-label="Tìm sản phẩm để thêm vào combo"
                        onChange={(event) => setItemSearch(event.target.value)}
                        placeholder="Tìm theo tên, SKU, mã hàng..."
                        value={itemSearch}
                      />
                    </label>
                    <div className="mt-1 grid max-h-52 gap-1 overflow-y-auto">
                      {filteredProducts.length ? (
                        filteredProducts.slice(0, 8).map((product) => (
                          <button
                            className="flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-item-hover disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={formItems.some((item) => item.productId === product.id)}
                            key={product.id}
                            onClick={() => addItem(product.id)}
                            type="button"
                          >
                            <span className="min-w-0">
                              <strong className="block truncate">
                                {String(product.name ?? '—')}
                              </strong>
                              <small className="block text-muted">
                                {String(product.code ?? product.sku ?? '—')}
                              </small>
                            </span>
                            <small className="shrink-0 text-muted">
                              {Number(product.purchasePrice ?? 0).toLocaleString('vi-VN')} ₫
                            </small>
                          </button>
                        ))
                      ) : (
                        <span className="p-3 text-sm text-muted">Không tìm thấy sản phẩm.</span>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="mt-3 grid gap-2">
              {formItems.map((item) => {
                const product = products.data?.data.find(
                  (candidate) => candidate.id === item.productId,
                );

                return (
                  <div
                    className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"
                    key={item.productId}
                  >
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate">
                        {String(product?.name ?? item.productId)}
                      </strong>
                      <small className="text-muted">
                        {String(product?.code ?? product?.sku ?? '—')} · Giá vốn{' '}
                        {Number(product?.purchasePrice ?? 0).toLocaleString('vi-VN')} ₫
                      </small>
                    </div>
                    <input
                      aria-label={`Số lượng ${String(product?.name ?? item.productId)}`}
                      className="input w-24"
                      min="0.01"
                      onChange={(event) => {
                        setFormItems((current) =>
                          current.map((currentItem) =>
                            currentItem.productId === item.productId
                              ? { ...currentItem, quantity: event.target.value }
                              : currentItem,
                          ),
                        );
                      }}
                      step="0.01"
                      type="number"
                      value={item.quantity}
                    />
                    <button
                      aria-label={`Xóa ${String(product?.name ?? item.productId)}`}
                      className="btn-icon"
                      onClick={() => removeItem(item.productId)}
                      type="button"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="form-grid sm:grid-cols-3">
            <div className="field">
              <label htmlFor="combo-purchase-price">Giá vốn tự tính (₫)</label>
              <input
                className="input"
                id="combo-purchase-price"
                readOnly
                value={Number(purchasePriceTotal).toLocaleString('vi-VN')}
              />
            </div>
            <div className="field">
              <label htmlFor="combo-price">
                Giá bán (₫) <span className="text-red-500">*</span>
              </label>
              <input
                className="input"
                id="combo-price"
                min="0"
                onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
                type="number"
                value={form.sellingPrice}
              />
            </div>
            <div className="field">
              <label htmlFor="combo-tax-rate">VAT (%)</label>
              <input
                className="input"
                id="combo-tax-rate"
                min="0"
                onChange={(event) => setForm({ ...form, taxRate: event.target.value })}
                type="number"
                value={form.taxRate}
              />
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="combo-barcode">Mã vạch</label>
              <input
                className="input"
                id="combo-barcode"
                onChange={(event) => setForm({ ...form, barcode: event.target.value })}
                placeholder="Nhập mã vạch"
                value={form.barcode}
              />
            </div>
            <div className="field">
              <label htmlFor="combo-warranty">Thời gian bảo hành</label>
              <input
                className="input"
                id="combo-warranty"
                min="0"
                onChange={(event) => setForm({ ...form, warrantyMonths: event.target.value })}
                placeholder="VD: 12 tháng"
                type="number"
                value={form.warrantyMonths}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="combo-description">Mô tả</label>
            <textarea
              className="input min-h-24"
              id="combo-description"
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Nhập mô tả combo"
              value={form.description}
            />
          </div>
          <div className="border-t border-border pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold">Thuộc tính phiên bản</h3>
                <p className="mt-1 truncate whitespace-nowrap text-xs text-muted">
                  Ví dụ: Màu - Đỏ, Kích thước - 140. Có thể thêm thuộc tính cho combo.
                </p>
              </div>
              <button
                className="btn shrink-0 whitespace-nowrap"
                onClick={() => setAttributes((current) => [...current, { name: '', unit: '' }])}
                type="button"
              >
                <Plus className="size-4" />
                Thêm thuộc tính
              </button>
            </div>
            <div className="grid gap-2">
              {attributes.map((attribute, index) => (
                <div className="form-grid sm:grid-cols-[1fr_1fr_auto]" key={`attribute-${index}`}>
                  <input
                    aria-label={`Tên thuộc tính ${index + 1}`}
                    className="input"
                    onChange={(event) => {
                      setAttributes((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, name: event.target.value } : item,
                        ),
                      );
                    }}
                    placeholder="Tên thuộc tính"
                    value={attribute.name}
                  />
                  <input
                    aria-label={`Đơn vị thuộc tính ${index + 1}`}
                    className="input"
                    onChange={(event) => {
                      setAttributes((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, unit: event.target.value } : item,
                        ),
                      );
                    }}
                    placeholder="Đơn vị / giá trị"
                    value={attribute.unit}
                  />
                  <button
                    aria-label={`Xóa thuộc tính ${index + 1}`}
                    className="btn-icon"
                    onClick={() =>
                      setAttributes((current) => current.filter((_, i) => i !== index))
                    }
                    type="button"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setFormOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.name.trim() || !form.sellingPrice || !formItems.length || create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            {create.isPending ? 'Đang lưu...' : 'Lưu combo'}
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
