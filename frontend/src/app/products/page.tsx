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
import { Fragment, useMemo, useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { Toast } from '@/components/ui/toast';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  listResource,
  type RetailRecord,
  updateResource,
} from '@/features/workspace/retail.api';

const EMPTY_FORM = {
  code: '',
  name: '',
  unit: '',
  sellingPrice: '',
  brandId: '',
  categoryId: '',
  status: 'ACTIVE',
};

type ProductAttribute = {
  name: string;
  unit: string;
};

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
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [toast, setToast] = useState('');
  const brands = useQuery({
    queryKey: ['brands', 'product-options'],
    queryFn: () => listResource('brands', { page: 1, limit: 100 }),
  });
  const categories = useQuery({
    queryKey: ['categories', 'product-options'],
    queryFn: () => listResource('categories', { page: 1, limit: 100 }),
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
  const save = useMutation({
    mutationFn: () => {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        unit: form.unit.trim(),
        sellingPrice: form.sellingPrice || undefined,
        brandId: form.brandId || null,
        categoryId: form.categoryId || null,
        status: form.status,
        attributes,
      };

      return selectedProduct
        ? updateResource('products', selectedProduct.id, payload)
        : createResource('products', payload);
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
    : 'Thương hiệu';
  const selectedCategoryName = categoryId
    ? recordName(categories.data?.data.find((category) => category.id === categoryId))
    : 'Danh mục';
  const stockOptions = ['Tất cả', 'Hết hàng (= 0)', 'Sắp hết (< 10)'];
  const statusOptions = ['Tất cả trạng thái', 'Đang kinh doanh', 'Ngừng kinh doanh'];

  const openEditor = (product?: RetailRecord) => {
    setSelectedProduct(product ?? null);
    setForm(
      product
        ? {
            code: String(product.code ?? ''),
            name: String(product.name ?? ''),
            unit: String(product.unit ?? ''),
            sellingPrice: String(product.sellingPrice ?? ''),
            brandId: String(product.brandId ?? ''),
            categoryId: String(product.categoryId ?? ''),
            status: String(product.status ?? 'ACTIVE'),
          }
        : EMPTY_FORM,
    );
    setAttributes([]);
    setFormOpen(true);
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hàng hóa">
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
      <div className="ikiot-inner-page staffs-page products-page">
        <div className="ikiot-breadcrumb">
          <span>Trang chủ</span>
          <span>›</span>
          <span>Quản lý bán hàng</span>
          <span>›</span>
          <span className="text-foreground">Danh sách</span>
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Hàng hóa</h1>
            <p className="text-sm text-muted">Quản lý danh sách hàng hóa, giá bán và tồn kho</p>
          </div>
          <div className="ikiot-heading-actions record-actions">
            <button className="btn" type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn" type="button">
              <FileUp className="size-4" />
              Nhập file
            </button>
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
            triggerClassName="ikiot-filter staffs-filter"
            value={selectedBrandName}
          />
          <DropdownFilter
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
                    <input aria-label="Chọn tất cả hàng hóa" type="checkbox" />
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
                          <input aria-label={`Chọn ${recordName(product)}`} type="checkbox" />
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
                                <button className="btn btn-danger" type="button">
                                  <Trash2 className="size-4" />
                                  Xóa hàng hóa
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
              <label htmlFor="product-code">Mã hàng hóa</label>
              <input
                className="input"
                id="product-code"
                onChange={(event) => setForm({ ...form, code: event.target.value })}
                value={form.code}
              />
            </div>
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
              <label htmlFor="product-price">Giá bán</label>
              <input
                className="input"
                id="product-price"
                onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
                type="number"
                value={form.sellingPrice}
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
