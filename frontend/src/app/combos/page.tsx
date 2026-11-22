'use client';

import { ChevronDown, Edit3, Filter, Plus, Search, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useMemo, useState } from 'react';

import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  listResource,
  type RetailRecord,
  updateResourceAction,
} from '@/features/workspace/retail.api';

const EMPTY_FORM = {
  code: '',
  name: '',
  sellingPrice: '',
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
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const brands = useQuery({
    queryKey: ['brands', 'combo-options'],
    queryFn: () => listResource('brands', { page: 1, limit: 100 }),
  });
  const categories = useQuery({
    queryKey: ['categories', 'combo-options'],
    queryFn: () => listResource('categories', { page: 1, limit: 100, status: 'ACTIVE' }),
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
    mutationFn: () =>
      createResource('combos', {
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        sellingPrice: form.sellingPrice,
      }),
    onSuccess: async () => {
      setForm(EMPTY_FORM);
      setFormOpen(false);
      await client.invalidateQueries({ queryKey: ['combos'] });
    },
  });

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
            <button className="btn btn-primary" onClick={() => setFormOpen(true)} type="button">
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

                  return (
                    <Fragment key={combo.id}>
                      <tr onClick={() => setSelectedCombo(expanded ? null : combo)}>
                        <td />
                        <td>{String(combo.code ?? '—')}</td>
                        <td>
                          <strong>{comboName(combo)}</strong>
                        </td>
                        <td>—</td>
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
                              <div className="grid content-start gap-x-8 gap-y-5 pr-12 sm:grid-cols-3">
                                <span>
                                  Mã combo: <strong>{String(combo.code ?? '—')}</strong>
                                </span>
                                <span>
                                  Giá bán:{' '}
                                  <strong>
                                    {Number(combo.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫
                                  </strong>
                                </span>
                                <span>
                                  Số sản phẩm: <strong>—</strong>
                                </span>
                              </div>
                              <span>
                                <small className="block text-muted">Mô tả</small>
                                <strong>{String(combo.description ?? '—')}</strong>
                              </span>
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
                                <button className="btn btn-primary" type="button">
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

      <Modal onClose={() => setFormOpen(false)} open={formOpen} title="Thêm combo">
        <div className="space-y-5">
          <p className="text-sm text-muted">Nhập thông tin combo để thêm vào danh sách.</p>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="combo-code">Mã combo</label>
              <input
                className="input"
                id="combo-code"
                onChange={(event) => setForm({ ...form, code: event.target.value })}
                value={form.code}
              />
            </div>
            <div className="field">
              <label htmlFor="combo-name">
                Tên combo <span className="text-red-500">*</span>
              </label>
              <input
                className="input"
                id="combo-name"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                value={form.name}
              />
            </div>
            <div className="field">
              <label htmlFor="combo-price">Giá bán</label>
              <input
                className="input"
                id="combo-price"
                min="0"
                onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
                type="number"
                value={form.sellingPrice}
              />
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
            disabled={!form.name.trim() || !form.sellingPrice || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu combo
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
