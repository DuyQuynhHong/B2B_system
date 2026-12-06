'use client';

import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ChevronDown,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { Modal } from '@/components/ui/modal';
import { SearchFilter } from '@/components/ui/search-filter';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { useAuthStore } from '@/features/auth/auth.store';
import { listResource } from '@/features/workspace/retail.api';

import { usePromotionsQuery } from '../promotions.queries';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import type {
  Promotion,
  PromotionDetail,
  PromotionListQuery,
  PromotionOption,
} from '../promotions.types';
import { PromotionDetails } from './promotion-details';
import { PromotionForm } from './promotion-form';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

const defaultQuery: PromotionListQuery = {
  page: 1,
  limit: 10,
  sort: 'createdAt',
  direction: 'desc',
};

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function promotionDiscount(promotion: Promotion): string {
  const value = numberFormatter.format(Number(promotion.discountValue));

  return promotion.discountType === 'PERCENTAGE' ? `${value}%` : `${value} đ`;
}

function promotionStatus(promotion: Promotion) {
  if (promotion.status === 'INACTIVE') {
    return { label: 'Đã tắt', className: 'is-inactive' };
  }

  const now = Date.now();

  if (new Date(promotion.startAt).getTime() > now) {
    return { label: 'Chưa hiệu lực', className: 'is-upcoming' };
  }

  if (new Date(promotion.endAt).getTime() <= now) {
    return { label: 'Hết hạn', className: 'is-ended' };
  }

  return { label: 'Đang chạy', className: 'is-active' };
}

function optionsFrom(records: { id: string; [key: string]: unknown }[]): PromotionOption[] {
  return records.map((record) => ({ id: record.id, name: String(record.name ?? '') }));
}

export function PromotionsScreen() {
  const columns = useTableColumns({
    name: 'Tên chương trình',
    discount: 'Giảm giá',
    period: 'Thời gian',
    usage: 'Đã sử dụng',
    status: 'Trạng thái',
    actions: 'Chi tiết',
  });
  const [query, setQuery] = useState(defaultQuery);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionDetail>();
  const [expandedId, setExpandedId] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);
  const location = useWorkspaceLocation();
  const fixedBranch = location?.kind === 'branches' ? location : undefined;
  const promotionsQuery = usePromotionsQuery(query);
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const canManage = Boolean(permissions?.includes('promotions.write'));
  const selectAllRef = useRef<HTMLInputElement>(null);
  const promotions = promotionsQuery.data?.data ?? [];
  const meta = promotionsQuery.data?.meta;
  const total = meta?.total ?? 0;
  const pages = Math.max(1, meta?.totalPages ?? 1);
  const categoriesQuery = useQuery({
    queryKey: ['promotion-options', 'categories'],
    queryFn: () => listResource('categories', { page: 1, limit: 100, status: 'ACTIVE' }),
    enabled: formOpen,
  });
  const branchesQuery = useQuery({
    queryKey: ['promotion-options', 'branches'],
    queryFn: () => listResource('branches', { page: 1, limit: 100, status: 'ACTIVE' }),
    enabled: formOpen && !fixedBranch,
  });
  const productsQuery = useQuery({
    queryKey: ['promotion-options', 'products'],
    queryFn: async () => {
      const first = await listResource('products', { page: 1, limit: 100, status: 'ACTIVE' });
      const products = [...first.data];

      for (let page = 2; page <= first.meta.totalPages; page += 1) {
        const next = await listResource('products', { page, limit: 100, status: 'ACTIVE' });

        products.push(...next.data);
      }

      return products.map((product) => ({
        id: product.id,
        name: [product.name, product.code].filter(Boolean).join(' - '),
      }));
    },
    enabled: formOpen,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const keyword = search.trim() || undefined;

      setQuery((current) =>
        current.keyword === keyword ? current : { ...current, keyword, page: 1 },
      );
    }, 300);

    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelected([]);
    setExpandedId(undefined);
  }, [query]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selected.length > 0 && selected.length < promotions.length;
    }
  }, [promotions.length, selected.length]);

  const sortByName = () => {
    setQuery((current) => ({
      ...current,
      sort: 'name',
      direction: current.sort === 'name' && current.direction === 'asc' ? 'desc' : 'asc',
      page: 1,
    }));
  };
  const toggleSelected = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };
  const resetFilters = () => {
    setSearch('');
    setQuery({ ...defaultQuery, limit: query.limit });
  };
  const activeFilters = Boolean(search || query.state);

  function toggleDetails(id: string) {
    setExpandedId((current) => (current === id ? undefined : id));
  }

  function closeForm() {
    setFormOpen(false);
    setEditing(undefined);
  }

  return (
    <div className="catalog-list ikiot-inner-page staffs-page promotions-page">
      <CatalogListHeading
        scoped
        title="Khuyến mãi"
        section="CRM"
        description="Quản lý các chương trình khuyến mãi và mã giảm giá"
        actions={
          canManage ? (
            <button className="btn btn-primary" onClick={() => setFormOpen(true)} type="button">
              <Plus aria-hidden="true" />
              Thêm khuyến mãi
            </button>
          ) : null
        }
      />

      <TableToolbar columns={columns} filtersClassName="promotions-filters catalog-list-filters">
        <div className="promotion-search catalog-list-search">
          <Search aria-hidden="true" />
          <input
            aria-label="Tìm tên chương trình"
            className="input"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm tên chương trình..."
            type="search"
            value={search}
          />
          {search ? (
            <button aria-label="Xóa tìm kiếm" onClick={() => setSearch('')} type="button">
              <X aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <SearchFilter
          ariaLabel="Lọc trạng thái"
          onChange={(value) => {
            setQuery((current) => ({
              ...current,
              state: (value === 'ALL' ? undefined : value) as PromotionListQuery['state'],
              page: 1,
            }));
          }}
          options={[
            { value: 'ALL', label: 'Tất cả' },
            { value: 'RUNNING', label: 'Đang chạy' },
            { value: 'UPCOMING', label: 'Chưa hiệu lực' },
            { value: 'EXPIRED', label: 'Hết hạn' },
            { value: 'INACTIVE', label: 'Đã tắt' },
          ]}
          triggerLabel={query.state ? undefined : 'Trạng thái'}
          value={query.state ?? 'ALL'}
        />
        {activeFilters ? (
          <button className="btn" onClick={resetFilters} type="button">
            <RotateCcw aria-hidden="true" size={16} /> Xóa bộ lọc
          </button>
        ) : null}
      </TableToolbar>

      {promotionsQuery.isError ? (
        <div className="promotion-load-error" role="alert">
          Không thể tải danh sách khuyến mãi. Vui lòng thử lại.
        </div>
      ) : null}

      <section
        className="catalog-list-table-wrap promotions-table-wrap"
        aria-label="Danh sách khuyến mãi"
      >
        <div className="promotions-table-scroll">
          <table className="catalog-list-table promotions-table">
            <thead>
              <tr>
                <th className="promotion-checkbox-column">
                  <input
                    ref={selectAllRef}
                    aria-label="Chọn tất cả khuyến mãi trên trang"
                    checked={promotions.length > 0 && selected.length === promotions.length}
                    onChange={(event) =>
                      setSelected(event.target.checked ? promotions.map((item) => item.id) : [])
                    }
                    type="checkbox"
                  />
                </th>
                <th {...columns.cell('name')}>
                  <button className="promotion-sort-button" onClick={sortByName} type="button">
                    Tên chương trình
                    <ArrowDownUp aria-hidden="true" />
                  </button>
                </th>
                <th {...columns.cell('discount')}>{columns.label('discount')}</th>
                <th {...columns.cell('period')}>{columns.label('period')}</th>
                <th {...columns.cell('usage')}>{columns.label('usage')}</th>
                <th {...columns.cell('status')}>{columns.label('status')}</th>
                <th {...columns.cell('actions')} className="promotion-expand-column">
                  <span className="sr-only">Chi tiết</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((promotion) => {
                const status = promotionStatus(promotion);
                const expanded = expandedId === promotion.id;

                return (
                  <Fragment key={promotion.id}>
                    <DetailTableRow
                      className="promotion-main-row"
                      data-expanded={expanded}
                      onOpen={() => toggleDetails(promotion.id)}
                    >
                      <td className="promotion-checkbox-column">
                        <input
                          aria-label={`Chọn ${promotion.name}`}
                          checked={selected.includes(promotion.id)}
                          onChange={() => toggleSelected(promotion.id)}
                          type="checkbox"
                        />
                      </td>
                      <td {...columns.cell('name')}>
                        <button
                          aria-controls={`promotion-details-${promotion.id}`}
                          aria-expanded={expanded}
                          className="promotion-row-name"
                          onClick={() => toggleDetails(promotion.id)}
                          type="button"
                        >
                          <strong>{promotion.name}</strong>
                          {promotion.code ? <small>{promotion.code}</small> : null}
                        </button>
                      </td>
                      <td {...columns.cell('discount')}>{promotionDiscount(promotion)}</td>
                      <td {...columns.cell('period')}>
                        {dateFormatter.format(new Date(promotion.startAt))} –{' '}
                        {dateFormatter.format(new Date(promotion.endAt))}
                      </td>
                      <td {...columns.cell('usage')}>
                        {numberFormatter.format(promotion.usageCount)}
                      </td>
                      <td {...columns.cell('status')}>
                        <span className={`promotion-status ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                      <td {...columns.cell('actions')} className="promotion-expand-column">
                        <button
                          aria-label={
                            expanded
                              ? `Thu gọn ${promotion.name}`
                              : `Xem chi tiết ${promotion.name}`
                          }
                          aria-controls={`promotion-details-${promotion.id}`}
                          aria-expanded={expanded}
                          className="promotion-expand-button"
                          onClick={() => toggleDetails(promotion.id)}
                          type="button"
                        >
                          <ChevronDown aria-hidden size={16} />
                        </button>
                      </td>
                    </DetailTableRow>
                    {expanded ? (
                      <tr
                        className="promotion-expanded-row"
                        id={`promotion-details-${promotion.id}`}
                      >
                        <td colSpan={columns.span(1)}>
                          <PromotionDetails
                            permissions={permissions ?? []}
                            promotion={promotion}
                            onEdit={(detail) => {
                              setEditing(detail);
                              setFormOpen(true);
                            }}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {promotionsQuery.isLoading ? (
          <div className="promotions-empty-state" role="status">
            <LoaderCircle aria-hidden="true" className="animate-spin" />
            <strong>Đang tải khuyến mãi...</strong>
          </div>
        ) : null}

        {!promotionsQuery.isLoading && promotions.length === 0 ? (
          <div className="promotions-empty-state">
            <Ticket aria-hidden="true" />
            <strong>Không tìm thấy khuyến mãi nào</strong>
            <span>Thử thay đổi bộ lọc hoặc thêm khuyến mãi mới</span>
          </div>
        ) : null}
      </section>

      <PaginationFooter
        isLoading={promotionsQuery.isFetching}
        onPageSizeChange={(limit) => setQuery((current) => ({ ...current, limit, page: 1 }))}
        page={query.page}
        pageSize={query.limit}
        pageSizeOptions={[10, 20, 50]}
        setPage={(page) => setQuery((current) => ({ ...current, page }))}
        showRange
        total={total}
        totalLabel="khuyến mãi"
        totalPages={pages}
      />

      <Modal
        className="promotion-modal"
        onClose={closeForm}
        open={formOpen}
        title={editing ? 'Chỉnh sửa khuyến mãi' : 'Thêm khuyến mãi mới'}
      >
        <PromotionForm
          branches={optionsFrom(branchesQuery.data?.data ?? [])}
          fixedBranch={fixedBranch}
          categories={optionsFrom(categoriesQuery.data?.data ?? [])}
          products={productsQuery.data ?? []}
          key={editing?.id ?? 'new'}
          promotion={editing}
          onCancel={closeForm}
          onSaved={closeForm}
        />
      </Modal>
    </div>
  );
}
