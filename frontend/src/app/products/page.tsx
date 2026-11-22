'use client';

import {
  ChevronDown,
  Download,
  Edit3,
  FileUp,
  Filter,
  Plus,
  Search,
  Trash2,
  Eye,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { Toast } from '@/components/ui/toast';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  exportResource,
  importResource,
  listResource,
  type RetailRecord,
  updateResource,
  updateResourceAction,
} from '@/features/workspace/retail.api';

const EMPTY_FORM = {
  name: '',
  unit: '',
  barcode: '',
  purchasePrice: '',
  sellingPrice: '',
  taxRate: '',
  warrantyMonths: '',
  description: '',
  brandId: '',
  categoryId: '',
  status: 'ACTIVE',
};

type ProductAttribute = {
  name: string;
  unit: string;
};

function isProductAttribute(value: unknown): value is { name: string; unit?: string | null } {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const attribute = value as Record<string, unknown>;

  return (
    typeof attribute.name === 'string' &&
    (attribute.unit === undefined || attribute.unit === null || typeof attribute.unit === 'string')
  );
}

function productStatus(status: unknown) {
  return status === 'INACTIVE' ? 'Ngừng kinh doanh' : 'Đang kinh doanh';
}

function recordName(record: RetailRecord | undefined) {
  return String(record?.name ?? '—');
}

export default function ProductsPage() {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [openFilter, setOpenFilter] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedProduct, setSelectedProduct] = useState<RetailRecord | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [toast, setToast] = useState('');
  const importInputRef = useRef<HTMLInputElement>(null);
  const selectAllProductsRef = useRef<HTMLInputElement>(null);
  const brands = useQuery({
    queryKey: ['brands', 'product-options'],
    queryFn: () => listResource('brands', { page: 1, limit: 100 }),
  });
  const categories = useQuery({
    queryKey: ['categories', 'product-options'],
    queryFn: () => listResource('categories', { page: 1, limit: 100, status: 'ACTIVE' }),
  });
  const products = useQuery({
    queryKey: ['products', keyword, brandId, categoryId, statusFilter, page, pageSize],
    queryFn: () =>
      listResource('products', {
        page,
        limit: pageSize,
        keyword,
        brandId: brandId || undefined,
        categoryId: categoryId || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
  });
  const archive = useMutation({
    mutationFn: (id: string) =>
      updateResourceAction(`/products/${id}/status`, { status: 'INACTIVE' }),
    onSuccess: async () => {
      setSelectedProduct(null);
      setToast('Đã ngừng kinh doanh hàng hóa.');
      await client.invalidateQueries({ queryKey: ['products'] });
    },
  });
  const importProducts = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();

      body.append('file', file);

      return importResource('products', body);
    },
    onSuccess: async () => {
      setToast('Nhập hàng hóa thành công.');
      await client.invalidateQueries({ queryKey: ['products'] });
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        unit: form.unit.trim(),
        ...(form.barcode.trim() ? { barcode: form.barcode.trim() } : { barcode: null }),
        ...(form.purchasePrice.trim() ? { purchasePrice: form.purchasePrice.trim() } : {}),
        ...(form.taxRate.trim() ? { taxRate: form.taxRate.trim() } : {}),
        ...(form.warrantyMonths.trim() ? { warrantyMonths: Number(form.warrantyMonths) } : {}),
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
        ...(form.sellingPrice.trim() ? { sellingPrice: form.sellingPrice.trim() } : {}),
        brandId: form.brandId || null,
        categoryId: form.categoryId || null,
        attributes: attributes
          .filter((attribute) => attribute.name.trim())
          .map((attribute) => ({
            name: attribute.name.trim(),
            unit: attribute.unit.trim() || null,
          })),
      };

      const saved = selectedProduct
        ? updateResource('products', selectedProduct.id, payload)
        : createResource('products', payload);

      const product = await saved;

      if (product.status !== form.status) {
        await updateResourceAction(`/products/${product.id}/status`, { status: form.status });
      }

      return product;
    },
    onSuccess: async () => {
      setFormOpen(false);
      setSelectedProduct(null);
      setForm(EMPTY_FORM);
      setAttributes([]);
      setToast(selectedProduct ? 'Cập nhật hàng hóa thành công.' : 'Tạo hàng hóa thành công.');
      await client.invalidateQueries({ queryKey: ['products'] });
    },
  });
  const visibleProducts = useMemo(
    () =>
      (products.data?.data ?? []).filter((product) => {
        const stock = Number(product.stock ?? product.quantity ?? 0);

        return (
          stockFilter === 'ALL' ||
          (stockFilter === 'OUT' && stock === 0) ||
          (stockFilter === 'LOW' && stock > 0 && stock < 10)
        );
      }),
    [products.data?.data, stockFilter],
  );
  const visibleProductIds = visibleProducts.map((product) => product.id);
  const selectedVisibleCount = visibleProductIds.filter((id) =>
    selectedProductIds.includes(id),
  ).length;
  const allVisibleSelected =
    visibleProductIds.length > 0 && selectedVisibleCount === visibleProductIds.length;

  useEffect(() => {
    if (selectAllProductsRef.current) {
      selectAllProductsRef.current.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
    }
  }, [allVisibleSelected, selectedVisibleCount]);

  const toggleSelectAllProducts = (checked: boolean) => {
    setSelectedProductIds((currentIds) => {
      if (checked) {
        return Array.from(new Set([...currentIds, ...visibleProductIds]));
      }

      return currentIds.filter((id) => !visibleProductIds.includes(id));
    });
  };

  const toggleSelectedProduct = (id: string, checked: boolean) => {
    setSelectedProductIds((currentIds) => {
      if (checked) {
        return currentIds.includes(id) ? currentIds : [...currentIds, id];
      }

      return currentIds.filter((currentId) => currentId !== id);
    });
  };
  const brandOptions = [
    'Tất cả thương hiệu',
    ...(brands.data?.data.map((brand) => recordName(brand)) ?? []),
  ];
  const categoryOptions = [
    'Tất cả danh mục',
    ...(categories.data?.data.map((category) => recordName(category)) ?? []),
  ];
  const selectedBrandName = brandId
    ? recordName(brands.data?.data.find((brand) => brand.id === brandId))
    : 'Tất cả thương hiệu';
  const selectedCategoryName = categoryId
    ? recordName(categories.data?.data.find((category) => category.id === categoryId))
    : 'Tất cả danh mục';
  const stockOptions = ['Tất cả', 'Hết hàng (= 0)', 'Sắp hết (< 10)'];
  const statusOptions = ['Tất cả trạng thái', 'Đang kinh doanh', 'Ngừng kinh doanh'];

  const openEditor = (product?: RetailRecord) => {
    setSelectedProduct(product ?? null);
    setForm(
      product
        ? {
            name: String(product.name ?? ''),
            unit: String(product.unit ?? ''),
            barcode: String(product.barcode ?? ''),
            purchasePrice: String(product.purchasePrice ?? ''),
            sellingPrice: String(product.sellingPrice ?? ''),
            taxRate: String(product.taxRate ?? ''),
            warrantyMonths: String(product.warrantyMonths ?? ''),
            description: String(product.description ?? ''),
            brandId: String(product.brandId ?? ''),
            categoryId: String(product.categoryId ?? ''),
            status: String(product.status ?? 'ACTIVE'),
          }
        : EMPTY_FORM,
    );
    setAttributes(
      product && Array.isArray(product.attributes)
        ? product.attributes.filter(isProductAttribute).map((attribute) => ({
            name: attribute.name,
            unit: attribute.unit ?? '',
          }))
        : [],
    );
    setFormOpen(true);
  };

  const downloadExport = async () => {
    try {
      const blob = await exportResource('products', {
        keyword,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'products.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setToast(error instanceof Error ? error.message : 'Không thể xuất hàng hóa.');
    }
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hàng hóa">
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
      <div className="ikiot-inner-page staffs-page products-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          Quản lý bán hàng
          <span>›</span>
          Danh sách
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Hàng hóa</h1>
            <p className="text-sm text-muted">Quản lý danh sách hàng hóa, giá bán và tồn kho</p>
          </div>
          <div className="ikiot-heading-actions record-actions">
            <button className="btn" onClick={() => void downloadExport()} type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn" onClick={() => importInputRef.current?.click()} type="button">
              <FileUp className="size-4" />
              Nhập file
            </button>
            <input
              ref={importInputRef}
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];

                if (file) {
                  importProducts.mutate(file);
                }

                event.target.value = '';
              }}
              type="file"
            />
            <button className="btn btn-primary" onClick={() => openEditor()} type="button">
              <Plus className="size-4" />
              Thêm hàng hóa
            </button>
          </div>
        </div>

        <div className="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search className="size-4" />
            <input
              aria-label="Tìm hàng hóa"
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên, mã hàng"
              value={keyword}
            />
          </label>
          <DropdownFilter
            onChange={(value) => {
              const brand = brands.data?.data.find((item) => recordName(item) === value);

              setBrandId(value === 'Tất cả thương hiệu' ? '' : (brand?.id ?? ''));
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 0 ? null : 0)}
            open={openFilter === 0}
            options={brandOptions}
            triggerClassName="ikiot-filter staffs-filter products-brand-filter"
            value={selectedBrandName}
          />
          <DropdownFilter
            ariaLabel="Lọc theo danh mục"
            onChange={(value) => {
              const category = categories.data?.data.find((item) => recordName(item) === value);

              setCategoryId(value === 'Tất cả danh mục' ? '' : (category?.id ?? ''));
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 1 ? null : 1)}
            open={openFilter === 1}
            options={categoryOptions}
            triggerClassName="ikiot-filter staffs-filter"
            value={selectedCategoryName}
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

        <section className="ikiot-report-card staffs-card products-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table products-table">
              <thead>
                <tr>
                  <th className="w-12">
                    <input
                      ref={selectAllProductsRef}
                      aria-label="Chọn tất cả hàng hóa trên trang"
                      checked={allVisibleSelected}
                      onChange={(event) => toggleSelectAllProducts(event.target.checked)}
                      type="checkbox"
                    />
                  </th>
                  <th>Tên hàng hóa</th>
                  <th>Thương hiệu</th>
                  <th>Danh mục</th>
                  <th>Trạng thái</th>
                  <th>Tồn kho</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => {
                  const expanded = selectedProduct?.id === product.id;
                  const stock = Number(product.stock ?? product.quantity ?? 0);

                  return (
                    <Fragment key={product.id}>
                      <tr onClick={() => setSelectedProduct(expanded ? null : product)}>
                        <td>
                          <input
                            aria-label={`Chọn ${recordName(product)}`}
                            checked={selectedProductIds.includes(product.id)}
                            onChange={(event) => {
                              event.stopPropagation();
                              toggleSelectedProduct(product.id, event.target.checked);
                            }}
                            type="checkbox"
                          />
                        </td>
                        <td>
                          <strong>{recordName(product)}</strong>
                        </td>
                        <td>
                          {recordName(
                            brands.data?.data.find((brand) => brand.id === product.brandId),
                          )}
                        </td>
                        <td>
                          {recordName(
                            categories.data?.data.find(
                              (category) => category.id === product.categoryId,
                            ),
                          )}
                        </td>
                        <td>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                            {productStatus(product.status)}
                          </span>
                        </td>
                        <td className={stock === 0 ? 'text-red-500' : ''}>{stock}</td>
                        <td>
                          <ChevronDown className={expanded ? 'rotate-180' : ''} />
                        </td>
                      </tr>
                      {expanded ? (
                        <tr key={`${product.id}-detail`}>
                          <td colSpan={7}>
                            <div className="relative grid gap-4 p-4">
                              <div className="grid content-start gap-x-8 gap-y-5 pr-12 sm:grid-cols-4">
                                <span>
                                  Mã hàng: <strong>{String(product.code ?? '—')}</strong>
                                </span>
                                <span>
                                  SKU: <strong>{String(product.sku ?? '—')}</strong>
                                </span>
                                <span>
                                  Giá bán:{' '}
                                  <strong>
                                    {Number(product.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫
                                  </strong>
                                </span>
                                <span>
                                  Tồn kho: <strong>{stock}</strong>
                                </span>
                              </div>
                              <div className="grid gap-4 sm:grid-cols-2">
                                <span>
                                  <small className="block text-muted">Mã vạch</small>
                                  <strong>{String(product.barcode ?? '—')}</strong>
                                </span>
                                <span>
                                  <small className="block text-muted">Tên phiên bản</small>
                                  <strong>{recordName(product)}</strong>
                                </span>
                              </div>
                              <Eye className="absolute right-4 top-8 size-5" />
                              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                                <button
                                  className="btn btn-danger"
                                  disabled={archive.isPending}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    archive.mutate(product.id);
                                  }}
                                  type="button"
                                >
                                  <Trash2 className="size-4" />
                                  {archive.isPending ? 'Đang xử lý...' : 'Ngừng kinh doanh'}
                                </button>
                                <div className="hidden">
                                  <button className="btn" type="button">
                                    <Plus className="size-4" />
                                    Thêm phiên bản
                                  </button>
                                </div>
                                <button
                                  className="btn btn-primary"
                                  onClick={() => openEditor(product)}
                                  type="button"
                                >
                                  <Edit3 className="size-4" />
                                  Chỉnh sửa
                                </button>
                              </div>
                              <div className="hidden">
                                <button className="btn" type="button">
                                  <Eye className="size-4" />
                                  Xem
                                </button>
                                <button
                                  className="btn btn-primary"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openEditor(product);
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
            {products.isError ? (
              <p className="error-block" role="alert">
                {products.error.message}
              </p>
            ) : null}
            {!visibleProducts.length && !products.isLoading ? (
              <div className="empty-state">Chưa có hàng hóa phù hợp.</div>
            ) : null}
          </div>
        </section>
        <PaginationFooter
          isLoading={products.isFetching}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={products.data?.meta?.total ?? 0}
          totalLabel="hàng hóa"
          totalPages={products.data?.meta?.totalPages ?? 1}
        />
      </div>

      <Modal
        className="sm:max-w-3xl"
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={selectedProduct ? 'Chỉnh sửa hàng hóa' : 'Thêm hàng hóa'}
      >
        <div className="space-y-5">
          <p className="text-sm text-muted">
            {selectedProduct
              ? 'Cập nhật thông tin hàng hóa. Nhấn Lưu khi hoàn tất.'
              : 'Nhập thông tin hàng hóa để thêm vào danh sách.'}
          </p>
          <div className="field">
            <label htmlFor="product-name">
              Tên hàng hóa <span className="text-red-500">*</span>
            </label>
            <input
              className="input"
              id="product-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              value={form.name}
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="product-unit">Đơn vị</label>
              <input
                className="input"
                id="product-unit"
                onChange={(event) => setForm({ ...form, unit: event.target.value })}
                placeholder="Ví dụ: cái"
                value={form.unit}
              />
            </div>
            <div className="field">
              <label htmlFor="product-barcode">Mã vạch</label>
              <input
                className="input"
                id="product-barcode"
                onChange={(event) => setForm({ ...form, barcode: event.target.value })}
                value={form.barcode}
              />
            </div>
            <div className="field">
              <label htmlFor="product-brand">Thương hiệu</label>
              <select
                className="input"
                id="product-brand"
                onChange={(event) => setForm({ ...form, brandId: event.target.value })}
                value={form.brandId}
              >
                <option value="">Không có</option>
                {brands.data?.data.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {recordName(brand)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="product-category">Danh mục</label>
              <select
                className="input"
                id="product-category"
                onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
                value={form.categoryId}
              >
                <option value="">Chọn danh mục</option>
                {categories.data?.data.map((category) => (
                  <option key={category.id} value={category.id}>
                    {recordName(category)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="product-purchase-price">Giá vốn</label>
              <input
                className="input"
                id="product-purchase-price"
                min="0"
                onChange={(event) => setForm({ ...form, purchasePrice: event.target.value })}
                type="number"
                value={form.purchasePrice}
              />
            </div>
            <div className="field">
              <label htmlFor="product-price">Giá bán</label>
              <input
                className="input"
                id="product-price"
                min="0"
                onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
                type="number"
                value={form.sellingPrice}
              />
            </div>
            <div className="field">
              <label htmlFor="product-vat">VAT (%)</label>
              <input
                className="input"
                id="product-vat"
                min="0"
                onChange={(event) => setForm({ ...form, taxRate: event.target.value })}
                step="0.01"
                type="number"
                value={form.taxRate}
              />
            </div>
            <div className="field">
              <label htmlFor="product-warranty">Thời gian bảo hành (tháng)</label>
              <input
                className="input"
                id="product-warranty"
                min="0"
                onChange={(event) => setForm({ ...form, warrantyMonths: event.target.value })}
                type="number"
                value={form.warrantyMonths}
              />
            </div>
            <div className="field">
              <label htmlFor="product-status">Trạng thái</label>
              <select
                className="input"
                id="product-status"
                onChange={(event) => setForm({ ...form, status: event.target.value })}
                value={form.status}
              >
                <option value="ACTIVE">Đang kinh doanh</option>
                <option value="INACTIVE">Ngừng kinh doanh</option>
              </select>
            </div>
            <div className="field sm:col-span-2">
              <label htmlFor="product-description">Mô tả hàng hóa</label>
              <textarea
                className="input min-h-24 resize-none"
                id="product-description"
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                value={form.description}
              />
            </div>
          </div>
          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">Thuộc tính hàng hóa</h3>
                <p className="mt-1 text-xs text-muted">
                  Mỗi phiên bản nhập giá trị cho các thuộc tính này.
                </p>
              </div>
              <button
                className="btn"
                onClick={() => setAttributes([...attributes, { name: '', unit: '' }])}
                type="button"
              >
                <Plus className="size-4" />
                Thêm thuộc tính
              </button>
            </div>
            {attributes.map((attribute, index) => (
              <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2" key={`attribute-${index}`}>
                <input
                  className="input"
                  onChange={(event) => {
                    const next = [...attributes];

                    next[index] = { ...attribute, name: event.target.value };

                    setAttributes(next);
                  }}
                  placeholder="Tên thuộc tính (VD: Màu)"
                  value={attribute.name}
                />
                <input
                  className="input"
                  onChange={(event) => {
                    const next = [...attributes];

                    next[index] = { ...attribute, unit: event.target.value };

                    setAttributes(next);
                  }}
                  placeholder="Đơn vị (VD: cái)"
                  value={attribute.unit}
                />
                <button
                  aria-label="Xóa thuộc tính"
                  className="btn"
                  onClick={() =>
                    setAttributes(attributes.filter((_, itemIndex) => itemIndex !== index))
                  }
                  type="button"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
        {save.isError ? (
          <p className="field-error" role="alert">
            {save.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setFormOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!form.name.trim() || !form.unit.trim() || save.isPending}
            onClick={() => save.mutate()}
            type="button"
          >
            {save.isPending ? 'Đang lưu...' : selectedProduct ? 'Lưu thay đổi' : 'Lưu hàng hóa'}
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
