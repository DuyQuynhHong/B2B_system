'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { RequiredMark } from '@/components/ui/required-mark';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useAuthStore } from '@/features/auth/auth.store';
import { CatalogStockDialog } from '@/features/catalog/catalog-stock-dialog';

import { MoneyInput } from '@/components/ui/money-input';
import { ChevronDown, Download, Edit3, FileUp, Plus, Search, Trash2, Eye } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState } from 'react';

import { SearchFilter } from '@/components/ui/search-filter';
import {
  CatalogImage,
  CatalogImageField,
  uploadCatalogImage,
} from '@/features/catalog/catalog-image';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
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
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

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

const averageCostFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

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
  const columns = useTableColumns({
    image: 'Hình minh họa',
    name: 'Tên hàng hóa',
    brand: 'Thương hiệu',
    category: 'Danh mục',
    status: 'Trạng thái',
    stock: 'Tồn kho',
  });
  const canChangeStatus = useAuthStore(
    (state) => state.session?.user.permissions.includes('products.status') ?? false,
  );
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const canWrite = permissions?.includes('products.write') ?? false;
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedProduct, setSelectedProduct] = useState<RetailRecord | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [image, setImage] = useState<{ url?: string | null; file: File | null; changed?: boolean }>(
    { file: null },
  );
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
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
  const location = useWorkspaceLocation();
  const allLocations =
    useAuthStore((state) => Boolean(state.session && !state.session.user.branchId)) && !location;

  useEffect(() => {
    setPage(1);
    setSelectedProduct(null);
    setSelectedProductIds([]);
  }, [location?.id, location?.kind]);

  const products = useQuery({
    queryKey: [
      'products',
      keyword,
      brandId,
      categoryId,
      statusFilter,
      stockFilter,
      location?.kind,
      location?.id,
      page,
      pageSize,
    ],
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    queryFn: () =>
      listResource('products', {
        page,
        limit: pageSize,
        branchId: location?.kind === 'branches' ? location.id : undefined,
        warehouseId: location?.kind === 'warehouses' ? location.id : undefined,
        stockFilter: stockFilter === 'ALL' ? undefined : stockFilter,
        keyword,
        brandId: brandId || undefined,
        categoryId: categoryId || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
  });
  const confirmAction = useActionConfirmation();
  const archive = useMutation({
    mutationFn: (id: string) =>
      updateResourceAction(`/products/${id}/status`, { status: 'INACTIVE' }),
    onSuccess: async () => {
      setSelectedProduct(null);
      notify('Đã ngừng kinh doanh hàng hóa.');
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
      notify('Nhập hàng hóa thành công.');
      await client.invalidateQueries({ queryKey: ['products'] });
    },
  });
  const removingImage = Boolean(
    selectedProduct?.imageUrl && image.changed && !image.url && !image.file,
  );
  const originalAttributes = Array.isArray(selectedProduct?.attributes)
    ? selectedProduct.attributes
    : [];
  const removedAttributes = Math.max(
    0,
    originalAttributes.length - attributes.filter((attribute) => attribute.name.trim()).length,
  );
  const save = useMutation({
    mutationFn: async () => {
      let imageUrl = image.url;

      if (image.file) {
        imageUrl = await uploadCatalogImage(image.file);
        setImage({ url: imageUrl, file: null, changed: true });
      }

      const payload = {
        ...(image.file || image.changed ? { imageUrl } : {}),
        ...(canChangeStatus && form.status !== (selectedProduct?.status ?? 'ACTIVE')
          ? { status: form.status }
          : {}),
        name: form.name.trim(),
        unit: form.unit.trim(),
        ...(form.barcode.trim() ? { barcode: form.barcode.trim() } : { barcode: null }),
        ...(form.purchasePrice.trim() ? { purchasePrice: form.purchasePrice.trim() } : {}),
        ...(form.taxRate.trim() ? { taxRate: form.taxRate.trim() } : {}),
        ...(form.warrantyMonths.trim() ? { warrantyMonths: Number(form.warrantyMonths) } : {}),
        description: form.description.trim() || null,
        ...(form.sellingPrice.trim() ? { sellingPrice: form.sellingPrice.trim() } : {}),
        ...((form.brandId || null) !== (selectedProduct?.brandId ?? null)
          ? { brandId: form.brandId || null }
          : {}),
        ...((form.categoryId || null) !== (selectedProduct?.categoryId ?? null)
          ? { categoryId: form.categoryId || null }
          : {}),
        attributes: attributes
          .filter((attribute) => attribute.name.trim())
          .map((attribute) => ({
            name: attribute.name.trim(),
            unit: attribute.unit.trim() || null,
          })),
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
      notify(
        removingImage || removedAttributes
          ? 'Đã cập nhật hàng hóa và gỡ các mục đã chọn.'
          : selectedProduct
            ? 'Cập nhật hàng hóa thành công.'
            : 'Tạo hàng hóa thành công.',
      );
      await client.invalidateQueries({
        predicate: ({ queryKey: [scope, resource] }) =>
          scope === 'products' ||
          (scope === 'lookup' && resource === 'products') ||
          scope === 'combo' ||
          scope === 'purchase' ||
          scope === 'imports' ||
          scope === 'stock-adjustment-products' ||
          scope === 'stock-adjustment-detail' ||
          scope === 'stock-transfer-products',
      });
    },
  });
  const visibleProducts = products.data?.data ?? [];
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
    { value: '', label: 'Tất cả thương hiệu' },
    ...(brands.data?.data.map((item) => ({ value: item.id, label: recordName(item) })) ?? []),
  ];
  const categoryOptions = [
    { value: '', label: 'Tất cả danh mục' },
    ...(categories.data?.data.map((item) => ({ value: item.id, label: recordName(item) })) ?? []),
  ];
  const stockOptions = [
    { value: 'ALL', label: 'Tất cả' },
    { value: 'OUT', label: 'Hết hàng (= 0)' },
    { value: 'LOW', label: 'Sắp hết (< 10)' },
  ];
  const statusOptions = [
    { value: 'ALL', label: 'Tất cả trạng thái' },
    { value: 'ACTIVE', label: 'Đang kinh doanh' },
    { value: 'INACTIVE', label: 'Ngừng kinh doanh' },
  ];

  const openEditor = (product?: RetailRecord) => {
    save.reset();
    setSelectedProduct(product ?? null);
    setImage({ url: typeof product?.imageUrl === 'string' ? product.imageUrl : null, file: null });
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
      notify(error instanceof Error ? error.message : 'Không thể xuất hàng hóa.', 'error');
    }
  };

  const canSubmit = canWrite && !save.isPending && Boolean(form.name.trim() && form.unit.trim());

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hàng hóa">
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
            <h1 className="text-2xl font-bold tracking-tight">
              <WorkspacePageTitle title="Hàng hóa" />
            </h1>
            <p className="text-sm text-muted">Quản lý danh sách hàng hóa, giá bán và tồn kho</p>
          </div>
          <div className="ikiot-heading-actions record-actions">
            {dataFileActionsEnabled ? (
              <>
                <button
                  className="btn"
                  disabled={!permissions?.includes('products.export')}
                  onClick={() => void downloadExport()}
                  type="button"
                >
                  <Download className="size-4" />
                  Xuất file
                </button>
                <button
                  className="btn"
                  disabled={!permissions?.includes('products.import')}
                  onClick={() => importInputRef.current?.click()}
                  type="button"
                >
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
              </>
            ) : null}
            <button
              className="btn btn-primary"
              disabled={!canWrite}
              onClick={() => openEditor()}
              type="button"
            >
              <Plus className="size-4" />
              Thêm hàng hóa
            </button>
          </div>
        </div>

        <TableToolbar columns={columns} filtersClassName="staffs-filters">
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
          <SearchFilter
            ariaLabel="Lọc theo thương hiệu"
            onChange={(value) => {
              setBrandId(value);
              setPage(1);
            }}
            options={brandOptions}
            triggerClassName="ikiot-filter staffs-filter products-brand-filter"
            value={brandId}
          />
          <SearchFilter
            ariaLabel="Lọc theo danh mục"
            onChange={(value) => {
              setCategoryId(value);
              setPage(1);
            }}
            options={categoryOptions}
            triggerClassName="ikiot-filter staffs-filter"
            value={categoryId}
          />
          <SearchFilter
            ariaLabel="Lọc theo tồn kho"
            onChange={(value) => {
              setStockFilter(value);
              setPage(1);
            }}
            options={stockOptions}
            triggerClassName="ikiot-filter staffs-filter"
            triggerLabel={stockFilter === 'ALL' ? 'Tồn kho' : undefined}
            value={stockFilter}
          />
          <SearchFilter
            ariaLabel="Lọc theo trạng thái"
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            options={statusOptions}
            triggerClassName="ikiot-filter staffs-filter"
            triggerLabel={statusFilter === 'ALL' ? 'Trạng thái' : undefined}
            value={statusFilter}
          />
        </TableToolbar>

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
                  <th {...columns.cell('image')} className="catalog-image-column">
                    {columns.label('image')}
                  </th>
                  <th {...columns.cell('name')}>{columns.label('name')}</th>
                  <th {...columns.cell('brand')}>{columns.label('brand')}</th>
                  <th {...columns.cell('category')}>{columns.label('category')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                  <th {...columns.cell('stock')}>{columns.label('stock')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => {
                  const expanded = selectedProduct?.id === product.id;
                  const stock = Number(product.stock ?? 0);

                  return (
                    <Fragment key={product.id}>
                      <DetailTableRow
                        aria-expanded={expanded}
                        onOpen={() => setSelectedProduct(expanded ? null : product)}
                        tabIndex={0}
                      >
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
                        <td {...columns.cell('image')} className="catalog-image-column">
                          <CatalogImage src={product.imageUrl} size={46} />
                        </td>
                        <td {...columns.cell('name')}>
                          <strong>{recordName(product)}</strong>
                        </td>
                        <td {...columns.cell('brand')}>
                          {recordName(
                            brands.data?.data.find((brand) => brand.id === product.brandId),
                          )}
                        </td>
                        <td {...columns.cell('category')}>
                          {recordName(
                            categories.data?.data.find(
                              (category) => category.id === product.categoryId,
                            ),
                          )}
                        </td>
                        <td {...columns.cell('status')}>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-xs text-success">
                            {productStatus(product.status)}
                          </span>
                        </td>
                        <td
                          {...columns.cell('stock')}
                          className={stock <= 0 ? 'text-error-text' : ''}
                        >
                          {stock}
                        </td>
                        <td>
                          <ChevronDown className={expanded ? 'rotate-180' : ''} />
                        </td>
                      </DetailTableRow>
                      {expanded ? (
                        <tr key={`${product.id}-detail`}>
                          <td colSpan={columns.span(2)}>
                            <div className="relative grid gap-4 p-4">
                              <div className="catalog-detail-overview">
                                <CatalogImage src={product.imageUrl} size={96} />
                                <dl className="catalog-detail-fields">
                                  <div>
                                    <dt>Mã hàng</dt>
                                    <dd>{String(product.code ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>SKU</dt>
                                    <dd>{String(product.sku ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>Mã vạch</dt>
                                    <dd>{String(product.barcode ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>Giá bán</dt>
                                    <dd className="catalog-detail-price">
                                      {Number(product.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Tên phiên bản</dt>
                                    <dd>{recordName(product)}</dd>
                                  </div>
                                  <div>
                                    <dt>Tồn kho</dt>
                                    <dd className="tabular-nums">{stock}</dd>
                                  </div>
                                  {product.averageCost !== undefined ? (
                                    <div>
                                      <dt>Giá vốn bình quân</dt>
                                      <dd className="tabular-nums">
                                        {product.averageCost === null
                                          ? '—'
                                          : `${averageCostFormat.format(Number(product.averageCost))} ₫`}
                                      </dd>
                                    </div>
                                  ) : null}
                                </dl>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                                <button
                                  className="btn btn-danger"
                                  disabled={!canChangeStatus || archive.isPending}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    confirmAction({
                                      title: 'Ngừng kinh doanh hàng hóa?',
                                      description: `“${recordName(product)}” sẽ chuyển sang trạng thái ngừng kinh doanh.`,
                                      confirmLabel: 'Ngừng kinh doanh',
                                      onConfirm: () => archive.mutateAsync(product.id),
                                    });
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
                                <div className="ml-auto flex flex-wrap justify-end gap-2">
                                  {allLocations ? (
                                    <CatalogStockDialog
                                      id={product.id}
                                      name={recordName(product)}
                                      resource="products"
                                    />
                                  ) : null}
                                  <button
                                    className="btn btn-primary"
                                    disabled={!canWrite}
                                    onClick={() => openEditor(product)}
                                    type="button"
                                  >
                                    <Edit3 className="size-4" />
                                    Chỉnh sửa
                                  </button>
                                </div>
                              </div>
                              <div className="hidden">
                                <button className="btn" type="button">
                                  <Eye className="size-4" />
                                  Xem
                                </button>
                                <button
                                  className="btn btn-primary"
                                  disabled={!canWrite}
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
        onClose={() => !save.isPending && setFormOpen(false)}
        open={formOpen}
        title={selectedProduct ? 'Chỉnh sửa hàng hóa' : 'Thêm hàng hóa'}
      >
        <form
          aria-busy={save.isPending}
          onSubmit={(event) => {
            event.preventDefault();

            if (!canSubmit) {
              return;
            }

            if (removingImage || removedAttributes) {
              const changes = [
                removingImage ? 'ảnh minh họa' : '',
                removedAttributes ? removedAttributes + ' thuộc tính' : '',
              ]
                .filter(Boolean)
                .join(' và ');

              confirmAction({
                title: 'Xóa thông tin đã lưu của hàng hóa?',
                description: 'Khi lưu, ' + changes + ' sẽ được gỡ khỏi hàng hóa.',
                confirmLabel: 'Lưu thay đổi',
                onConfirm: () => save.mutateAsync(),
              });

              return;
            }

            save.mutate();
          }}
        >
          <div className="space-y-5" inert={save.isPending}>
            <p className="text-sm text-muted">
              {selectedProduct
                ? 'Cập nhật thông tin hàng hóa. Nhấn Lưu khi hoàn tất.'
                : 'Nhập thông tin hàng hóa để thêm vào danh sách.'}
            </p>
            <CatalogImageField
              disabled={save.isPending}
              file={image.file}
              onChange={(file, remove) =>
                setImage((current) =>
                  remove ? { url: null, file: null, changed: true } : { ...current, file },
                )
              }
              src={image.url}
            />
            <div className="field">
              <label htmlFor="product-name">
                Tên hàng hóa <span className="text-error-text">*</span>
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
                <label htmlFor="product-unit">
                  Đơn vị
                  <RequiredMark />
                </label>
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
                  <option value="">Không có thương hiệu</option>
                  {form.brandId &&
                  !brands.data?.data.some((record) => record.id === form.brandId) ? (
                    <option value={form.brandId}>Thương hiệu đã gán</option>
                  ) : null}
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
                  <option value="">Không có danh mục</option>
                  {form.categoryId &&
                  !categories.data?.data.some((record) => record.id === form.categoryId) ? (
                    <option value={form.categoryId}>Danh mục đã gán</option>
                  ) : null}
                  {categories.data?.data.map((category) => (
                    <option key={category.id} value={category.id}>
                      {recordName(category)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="product-purchase-price">Giá vốn</label>
                <MoneyInput
                  className="input"
                  id="product-purchase-price"
                  onValueChange={(rawValue) => setForm({ ...form, purchasePrice: rawValue })}
                  value={form.purchasePrice}
                />
              </div>
              <div className="field">
                <label htmlFor="product-price">Giá bán</label>
                <MoneyInput
                  className="input"
                  id="product-price"
                  onValueChange={(rawValue) => setForm({ ...form, sellingPrice: rawValue })}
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
                  disabled={!canChangeStatus}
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
                <div
                  className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2"
                  key={`attribute-${index}`}
                >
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
            <button
              className="btn"
              disabled={save.isPending}
              onClick={() => setFormOpen(false)}
              type="button"
            >
              Hủy
            </button>
            <button className="btn btn-primary" disabled={!canSubmit} type="submit">
              {save.isPending ? 'Đang lưu...' : selectedProduct ? 'Lưu thay đổi' : 'Lưu hàng hóa'}
            </button>
          </div>
        </form>
      </Modal>
    </ProtectedAuthShell>
  );
}
