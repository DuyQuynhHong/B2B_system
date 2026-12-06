'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useAuthStore } from '@/features/auth/auth.store';
import { CatalogStockDialog } from '@/features/catalog/catalog-stock-dialog';

import { useActionConfirmation } from '@/components/ui/action-feedback';
import { SearchList } from '@/components/ui/search-list';

import { MoneyInput } from '@/components/ui/money-input';
import { ChevronDown, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useMemo, useState } from 'react';

import { QuantityInput } from '@/components/ui/quantity-input';
import { SearchFilter } from '@/components/ui/search-filter';
import {
  CatalogImage,
  CatalogImageField,
  CatalogItemLabel,
  uploadCatalogImage,
} from '@/features/catalog/catalog-image';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  getResource,
  listResource,
  type RetailRecord,
  updateResource,
  updateResourceAction,
} from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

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
  product?: RetailRecord;
};

type ComboDetail = RetailRecord & {
  items?: ComboItem[];
};

type ComboAttribute = {
  name: string;
  unit: string;
};

function validComboQuantity(value: string) {
  return /^\d{1,16}(?:\.\d{1,3})?$/.test(value) && Number(value) > 0;
}

function comboName(combo: RetailRecord) {
  return String(combo.name ?? '—');
}

function comboStatus(status: unknown) {
  return status === 'INACTIVE' ? 'Ngừng kinh doanh' : 'Đang kinh doanh';
}

export default function CombosPage() {
  const columns = useTableColumns({
    image: 'Hình minh họa',
    code: 'Mã combo',
    name: 'Tên combo',
    products: 'Số sản phẩm',
    stock: 'Tồn khả dụng (bộ)',
    price: 'Giá bán',
    status: 'Trạng thái',
  });
  const canChangeStatus = useAuthStore(
    (state) => state.session?.user.permissions.includes('combos.status') ?? false,
  );
  const canWrite = useAuthStore(
    (state) => state.session?.user.permissions.includes('combos.write') ?? false,
  );
  const client = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedCombo, setSelectedCombo] = useState<{ id: string; [key: string]: unknown } | null>(
    null,
  );
  const [editorComboId, setEditorComboId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [image, setImage] = useState<{ url?: string | null; file: File | null; changed?: boolean }>(
    { file: null },
  );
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

  const location = useWorkspaceLocation();
  const allLocations =
    useAuthStore((state) => Boolean(state.session && !state.session.user.branchId)) && !location;

  useEffect(() => {
    setPage(1);
    setSelectedCombo(null);
  }, [location?.id, location?.kind]);

  const combos = useQuery({
    queryKey: [
      'combos',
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
      listResource('combos', {
        keyword,
        page,
        limit: pageSize,
        branchId: location?.kind === 'branches' ? location.id : undefined,
        warehouseId: location?.kind === 'warehouses' ? location.id : undefined,
        stockFilter: stockFilter === 'ALL' ? undefined : stockFilter,
        brandId: brandId || undefined,
        categoryId: categoryId || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
  });
  const confirmAction = useActionConfirmation();
  const archive = useMutation({
    meta: { successMessage: 'Đã ngừng kinh doanh combo.' },
    mutationFn: (id: string) =>
      updateResourceAction(`/combos/${id}/status`, { status: 'INACTIVE' }),
    onSuccess: async () => {
      setSelectedCombo(null);
      await client.invalidateQueries({ queryKey: ['combos'] });
    },
  });
  const originalCombo =
    editorComboId && comboDetail.data?.id === editorComboId ? comboDetail.data : undefined;
  const removingImage = Boolean(
    originalCombo?.imageUrl && image.changed && !image.url && !image.file,
  );
  const removedComponents =
    originalCombo?.items?.filter(
      (item) => !formItems.some((next) => next.productId === item.productId),
    ).length ?? 0;
  const originalAttributes = Array.isArray(originalCombo?.attributes)
    ? originalCombo.attributes
    : [];
  const removedAttributes = Math.max(
    0,
    originalAttributes.length - attributes.filter((attribute) => attribute.name.trim()).length,
  );
  const create = useMutation({
    meta: {
      successMessage:
        removedComponents || removingImage || removedAttributes
          ? 'Đã cập nhật combo và lưu các mục đã xóa.'
          : editorComboId
            ? 'Đã cập nhật combo.'
            : 'Đã thêm combo.',
    },
    mutationFn: async () => {
      let imageUrl = image.url;

      if (image.file) {
        imageUrl = await uploadCatalogImage(image.file);
        setImage({ url: imageUrl, file: null, changed: true });
      }

      const payload = {
        ...(image.file || image.changed ? { imageUrl } : {}),
        ...(canChangeStatus && form.status !== (originalCombo?.status ?? 'ACTIVE')
          ? { status: form.status }
          : {}),
        name: form.name.trim(),
        ...((form.brandId || null) !== (originalCombo?.brandId ?? null)
          ? { brandId: form.brandId || null }
          : {}),
        ...((form.categoryId || null) !== (originalCombo?.categoryId ?? null)
          ? { categoryId: form.categoryId || null }
          : {}),
        barcode: form.barcode.trim() || null,
        sellingPrice: form.sellingPrice,
        taxRate: form.taxRate || '0',
        warrantyMonths: form.warrantyMonths ? Number(form.warrantyMonths) : 0,
        description: form.description.trim() || null,
        items: formItems.map(({ productId, quantity }) => ({ productId, quantity })),
        attributes: attributes
          .filter((attribute) => attribute.name.trim())
          .map((attribute) => ({
            name: attribute.name.trim(),
            unit: attribute.unit.trim() || null,
          })),
      };

      return editorComboId
        ? updateResource('combos', editorComboId, payload)
        : createResource('combos', payload);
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
          const product =
            products.data?.data.find((candidate) => candidate.id === item.productId) ??
            item.product;

          return total + Number(product?.purchasePrice ?? 0) * Number(item.quantity || 0);
        }, 0)
        .toFixed(2),
    [formItems, products.data?.data],
  );

  const openEditor = (combo?: RetailRecord) => {
    create.reset();
    setEditorComboId(combo?.id ?? null);
    setImage({ url: typeof combo?.imageUrl === 'string' ? combo.imageUrl : null, file: null });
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

  const visibleCombos = combos.data?.data ?? [];
  const brandOptions = [
    { value: '', label: 'Tất cả thương hiệu' },
    ...(brands.data?.data.map((item) => ({ value: item.id, label: String(item.name ?? '—') })) ??
      []),
  ];
  const categoryOptions = [
    { value: '', label: 'Tất cả danh mục' },
    ...(categories.data?.data.map((item) => ({
      value: item.id,
      label: String(item.name ?? '—'),
    })) ?? []),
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

  const canSubmit =
    !create.isPending &&
    Boolean(
      form.name.trim() &&
      form.sellingPrice &&
      formItems.length &&
      formItems.length <= 100 &&
      (!editorComboId || originalCombo) &&
      formItems.every((item) => validComboQuantity(item.quantity)),
    );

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
            <h1 className="text-2xl font-bold tracking-tight">
              <WorkspacePageTitle title="Combo" />
            </h1>
            <p className="text-sm text-muted">Quản lý các bộ sản phẩm bán theo giá trọn bộ</p>
          </div>
          <div className="ikiot-heading-actions record-actions">
            <button
              className="btn btn-primary"
              disabled={!canWrite}
              onClick={() => openEditor()}
              type="button"
            >
              <Plus className="size-4" />
              Thêm combo
            </button>
          </div>
        </div>

        <TableToolbar columns={columns} filtersClassName="staffs-filters">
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

        <section className="ikiot-report-card staffs-card products-card combos-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table products-table combos-table">
              <thead>
                <tr>
                  <th className="w-12" />
                  <th {...columns.cell('image')} className="catalog-image-column">
                    {columns.label('image')}
                  </th>
                  <th {...columns.cell('code')}>{columns.label('code')}</th>
                  <th {...columns.cell('name')}>{columns.label('name')}</th>
                  <th {...columns.cell('products')}>{columns.label('products')}</th>
                  <th {...columns.cell('stock')}>{columns.label('stock')}</th>
                  <th {...columns.cell('price')}>{columns.label('price')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibleCombos.map((combo) => {
                  const expanded = selectedCombo?.id === combo.id;
                  const detail = expanded ? comboDetail.data : undefined;
                  const detailItems = detail?.items ?? [];
                  const stock = Number(combo.stock ?? 0);

                  return (
                    <Fragment key={combo.id}>
                      <DetailTableRow
                        aria-expanded={expanded}
                        onOpen={() => setSelectedCombo(expanded ? null : combo)}
                        tabIndex={0}
                      >
                        <td />
                        <td {...columns.cell('image')} className="catalog-image-column">
                          <CatalogImage src={combo.imageUrl} size={46} />
                        </td>
                        <td {...columns.cell('code')}>{String(combo.code ?? '—')}</td>
                        <td {...columns.cell('name')}>
                          <strong>{comboName(combo)}</strong>
                        </td>
                        <td {...columns.cell('products')}>
                          {detail?.items?.length ?? Number(combo.itemCount ?? 0)}
                        </td>
                        <td
                          {...columns.cell('stock')}
                          className={stock === 0 ? 'text-error-text' : 'tabular-nums'}
                        >
                          {stock.toLocaleString('vi-VN')}
                        </td>
                        <td {...columns.cell('price')}>
                          {Number(combo.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫
                        </td>
                        <td {...columns.cell('status')}>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-xs text-success">
                            {comboStatus(combo.status)}
                          </span>
                        </td>
                        <td>
                          <ChevronDown className={expanded ? 'rotate-180' : ''} />
                        </td>
                      </DetailTableRow>
                      {expanded ? (
                        <tr key={`${combo.id}-detail`}>
                          <td colSpan={columns.span(2)}>
                            <div className="relative grid gap-4 p-4">
                              <div className="catalog-detail-overview">
                                <CatalogImage src={combo.imageUrl} size={96} />
                                <dl className="catalog-detail-fields">
                                  <div>
                                    <dt>Mã combo</dt>
                                    <dd>{String(combo.code ?? '—')}</dd>
                                  </div>
                                  <div>
                                    <dt>Tên combo</dt>
                                    <dd>{comboName(combo)}</dd>
                                  </div>
                                  <div>
                                    <dt>Giá bán</dt>
                                    <dd className="catalog-detail-price">
                                      {Number(combo.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Số sản phẩm</dt>
                                    <dd className="tabular-nums">{detailItems.length}</dd>
                                  </div>
                                  <div>
                                    <dt>Tồn khả dụng (bộ)</dt>
                                    <dd className="tabular-nums">
                                      {stock.toLocaleString('vi-VN')}
                                    </dd>
                                  </div>
                                  <div className="col-span-full">
                                    <dt>Mô tả</dt>
                                    <dd>{String(combo.description ?? '—')}</dd>
                                  </div>
                                </dl>
                              </div>
                              <div className="grid gap-2">
                                <small className="text-muted">Thành phần combo</small>
                                {comboDetail.isLoading ? (
                                  <span className="text-muted">Đang tải thành phần...</span>
                                ) : detailItems.length ? (
                                  detailItems.map((item) => {
                                    const product =
                                      products.data?.data.find(
                                        (candidate) => candidate.id === item.productId,
                                      ) ?? item.product;

                                    return (
                                      <div
                                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2"
                                        key={item.id ?? item.productId}
                                      >
                                        <CatalogItemLabel
                                          imageUrl={product?.imageUrl}
                                          name={String(product?.name ?? item.productId)}
                                          detail={String(product?.sku ?? product?.code ?? '—')}
                                        />
                                        <strong className="shrink-0 tabular-nums">
                                          × {item.quantity}
                                        </strong>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <span className="text-muted">Chưa có sản phẩm trong combo.</span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                                <button
                                  className="btn btn-danger"
                                  disabled={!canChangeStatus || archive.isPending}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    confirmAction({
                                      title: 'Ngừng kinh doanh combo?',
                                      description: `“${comboName(combo)}” sẽ chuyển sang trạng thái ngừng kinh doanh.`,
                                      confirmLabel: 'Ngừng kinh doanh',
                                      onConfirm: () => archive.mutateAsync(combo.id),
                                    });
                                  }}
                                  type="button"
                                >
                                  <Trash2 className="size-4" />
                                  {archive.isPending ? 'Đang xử lý...' : 'Ngừng kinh doanh'}
                                </button>
                                <div className="ml-auto flex flex-wrap justify-end gap-2">
                                  {allLocations ? (
                                    <CatalogStockDialog
                                      id={combo.id}
                                      name={comboName(combo)}
                                      resource="combos"
                                    />
                                  ) : null}
                                  <button
                                    className="btn btn-primary"
                                    disabled={!canWrite}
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
        onClose={() => !create.isPending && setFormOpen(false)}
        open={formOpen}
        title={editorComboId ? 'Chỉnh sửa combo' : 'Thêm combo mới'}
      >
        <form
          aria-busy={create.isPending}
          onSubmit={(event) => {
            event.preventDefault();

            if (!canSubmit) {
              return;
            }

            if (removedComponents || removingImage || removedAttributes) {
              const changes = [
                removedComponents ? `${removedComponents} thành phần` : '',
                removingImage ? 'ảnh minh họa' : '',
                removedAttributes ? removedAttributes + ' thuộc tính' : '',
              ]
                .filter(Boolean)
                .join(' và ');

              confirmAction({
                title: 'Xóa thông tin đã lưu của combo?',
                description: `Khi lưu, ${changes} sẽ được gỡ khỏi combo.`,
                confirmLabel: 'Lưu thay đổi',
                onConfirm: () => create.mutateAsync(),
              });

              return;
            }

            create.mutate();
          }}
        >
          <div className="space-y-5" inert={create.isPending}>
            <p className="text-sm text-muted">Điền thông tin combo mới. Nhấn Lưu khi hoàn tất.</p>
            <CatalogImageField
              disabled={create.isPending}
              file={image.file}
              onChange={(file, remove) =>
                setImage((current) =>
                  remove ? { url: null, file: null, changed: true } : { ...current, file },
                )
              }
              src={image.url}
            />
            <div className="field">
              <label htmlFor="combo-name">
                Tên hàng hóa <span className="text-error-text">*</span>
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
                  <option value="">Không có thương hiệu</option>
                  {form.brandId &&
                  !brands.data?.data.some((record) => record.id === form.brandId) ? (
                    <option value={form.brandId}>Thương hiệu đã gán</option>
                  ) : null}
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
                  <option value="">Không có danh mục</option>
                  {form.categoryId &&
                  !categories.data?.data.some((record) => record.id === form.categoryId) ? (
                    <option value={form.categoryId}>Danh mục đã gán</option>
                  ) : null}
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
                disabled={!canChangeStatus}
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
                    Thành phần combo <span className="text-error-text">*</span>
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
                      <SearchList
                        ariaLabel="Tìm sản phẩm để thêm vào combo"
                        autoFocus
                        emptyMessage="Không tìm thấy sản phẩm."
                        isItemDisabled={(product) =>
                          formItems.length >= 100 ||
                          formItems.some((item) => item.productId === product.id)
                        }
                        items={filteredProducts.slice(0, 8)}
                        onChange={setItemSearch}
                        onSelect={(product) => addItem(product.id)}
                        placeholder="Tìm theo tên, SKU, mã hàng..."
                        renderItem={(product) => (
                          <>
                            <CatalogImage src={product.imageUrl} size={32} />
                            <span className="grid min-w-0 flex-1 gap-0.5">
                              <strong>{String(product.name ?? '—')}</strong>
                              <small className="text-muted">
                                {String(product.code ?? product.sku ?? '—')}
                              </small>
                            </span>
                            <small className="shrink-0 text-muted">
                              {Number(product.purchasePrice ?? 0).toLocaleString('vi-VN')} ₫
                            </small>
                          </>
                        )}
                        showResults
                        value={itemSearch}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="mt-3 grid gap-2">
                {formItems.map((item) => {
                  const product =
                    products.data?.data.find((candidate) => candidate.id === item.productId) ??
                    item.product;

                  const itemName = String(product?.name ?? item.productId);
                  const sku = String(product?.sku ?? product?.code ?? '—');

                  return (
                    <div
                      className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_6.5rem_auto] sm:gap-3"
                      key={item.productId}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CatalogImage src={product?.imageUrl} />
                        <div className="min-w-0">
                          <strong className="block truncate text-sm" title={itemName}>
                            {itemName}
                          </strong>
                          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted">
                            <span className="max-w-full truncate" title={sku}>
                              {sku}
                            </span>
                            <span className="max-w-full truncate tabular-nums">
                              Giá vốn {Number(product?.purchasePrice ?? 0).toLocaleString('vi-VN')}{' '}
                              ₫
                            </span>
                          </div>
                        </div>
                      </div>
                      <QuantityInput
                        aria-label={`Số lượng ${itemName}`}
                        aria-invalid={!validComboQuantity(item.quantity)}
                        aria-describedby={
                          validComboQuantity(item.quantity) ? undefined : 'combo-quantity-error'
                        }
                        className="min-w-0"
                        inputMode="decimal"

                        min="0.001"
                        onValueChange={(value) => {
                          setFormItems((current) =>
                            current.map((currentItem) =>
                              currentItem.productId === item.productId
                                ? { ...currentItem, quantity: value }
                                : currentItem,
                            ),
                          );
                        }}
                        step="any"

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
                {formItems.some((item) => !validComboQuantity(item.quantity)) ? (
                  <p className="field-error" id="combo-quantity-error" role="alert">
                    Số lượng phải lớn hơn 0 và có tối đa 3 chữ số thập phân.
                  </p>
                ) : null}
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
                  Giá bán (₫) <span className="text-error-text">*</span>
                </label>
                <MoneyInput
                  className="input"
                  id="combo-price"
                  onValueChange={(rawValue) => setForm({ ...form, sellingPrice: rawValue })}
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
            <button
              className="btn"
              disabled={create.isPending}
              onClick={() => setFormOpen(false)}
              type="button"
            >
              Hủy
            </button>
            <button className="btn btn-primary" disabled={!canWrite || !canSubmit} type="submit">
              {create.isPending ? 'Đang lưu...' : 'Lưu combo'}
            </button>
          </div>
        </form>
      </Modal>
    </ProtectedAuthShell>
  );
}
