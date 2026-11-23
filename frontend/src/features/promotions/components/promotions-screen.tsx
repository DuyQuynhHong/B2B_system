'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Filter,
  LoaderCircle,
  Plus,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SearchFilter } from '@/components/ui/search-filter';
import { Select } from '@/components/ui/select';
import { useAuthStore } from '@/features/auth/auth.store';
import { listResource } from '@/features/workspace/retail.api';

import { usePromotionsQuery } from '../promotions.queries';
import type { Promotion, PromotionListQuery, PromotionOption } from '../promotions.types';
import { PromotionForm } from './promotion-form';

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
  const [query, setQuery] = useState(defaultQuery);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const promotionsQuery = usePromotionsQuery(query);
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const canManage = Boolean(permissions?.includes('promotions.write'));
  const statusRef = useRef<HTMLButtonElement>(null);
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
    enabled: formOpen,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => ({
        ...current,
        keyword: search.trim() || undefined,
        page: 1,
      }));
    }, 300);

    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelected([]);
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
  const from = total === 0 ? 0 : (query.page - 1) * query.limit + 1;
  const to = Math.min(query.page * query.limit, total);

  return (
    <div className="promotions-page">
      <div className="promotions-heading">
        <div>
          <nav aria-label="Đường dẫn" className="promotions-breadcrumb">
            <Link href="/dashboard">Trang chủ</Link>
            <ChevronRight aria-hidden="true" />
            <span>CRM</span>
            <ChevronRight aria-hidden="true" />
            <span aria-current="page">Khuyến mãi</span>
          </nav>
          <h1>Khuyến mãi</h1>
          <p>Quản lý các chương trình khuyến mãi và mã giảm giá</p>
        </div>
        {canManage ? (
          <Button className="promotion-primary-button" onClick={() => setFormOpen(true)}>
            <Plus aria-hidden="true" />
            Thêm khuyến mãi
          </Button>
        ) : null}
      </div>

      <div className="promotions-filters">
        <div className="promotion-search">
          <Search aria-hidden="true" />
          <Input
            aria-label="Tìm tên chương trình"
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
          triggerRef={statusRef}
          value={query.state ?? 'ALL'}
        />
        <button
          aria-label={activeFilters ? 'Xóa bộ lọc' : 'Chọn bộ lọc trạng thái'}
          className={`promotion-filter-button ${activeFilters ? 'is-active' : ''}`}
          onClick={() => (activeFilters ? resetFilters() : statusRef.current?.focus())}
          title={activeFilters ? 'Xóa bộ lọc' : 'Bộ lọc'}
          type="button"
        >
          <Filter aria-hidden="true" />
        </button>
      </div>

      {promotionsQuery.isError ? (
        <div className="promotion-load-error" role="alert">
          Không thể tải danh sách khuyến mãi. Vui lòng thử lại.
        </div>
      ) : null}

      <section className="promotions-table-wrap" aria-label="Danh sách khuyến mãi">
        <div className="promotions-table-scroll">
          <table className="promotions-table">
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
                <th>
                  <button className="promotion-sort-button" onClick={sortByName} type="button">
                    Tên chương trình
                    <ArrowDownUp aria-hidden="true" />
                  </button>
                </th>
                <th>Giảm giá</th>
                <th>Thời gian</th>
                <th>Đã sử dụng</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((promotion) => {
                const status = promotionStatus(promotion);

                return (
                  <tr key={promotion.id}>
                    <td className="promotion-checkbox-column">
                      <input
                        aria-label={`Chọn ${promotion.name}`}
                        checked={selected.includes(promotion.id)}
                        onChange={() => toggleSelected(promotion.id)}
                        type="checkbox"
                      />
                    </td>
                    <td>
                      <strong>{promotion.name}</strong>
                      {promotion.code ? <small>{promotion.code}</small> : null}
                    </td>
                    <td>{promotionDiscount(promotion)}</td>
                    <td>
                      {dateFormatter.format(new Date(promotion.startAt))} –{' '}
                      {dateFormatter.format(new Date(promotion.endAt))}
                    </td>
                    <td>{numberFormatter.format(promotion.usageCount)}</td>
                    <td>
                      <span className={`promotion-status ${status.className}`}>{status.label}</span>
                    </td>
                  </tr>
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

      <footer className="promotions-pagination">
        <label>
          Hiển thị
          <Select
            aria-label="Số khuyến mãi mỗi trang"
            onChange={(event) =>
              setQuery((current) => ({
                ...current,
                limit: Number(event.target.value),
                page: 1,
              }))
            }
            value={query.limit}
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </Select>
        </label>
        <span>
          {total ? `Hiển thị ${from}–${to} / ${total} khuyến mãi` : 'Không có khuyến mãi'}
        </span>
        <div>
          <span>
            Trang <strong>{query.page}</strong> / {pages}
          </span>
          <button
            aria-label="Trang trước"
            disabled={query.page <= 1}
            onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))}
            type="button"
          >
            <ChevronLeft aria-hidden="true" />
            Trước
          </button>
          <button
            aria-label="Trang tiếp theo"
            disabled={query.page >= pages}
            onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))}
            type="button"
          >
            Tiếp
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </footer>

      <Modal
        className="promotion-modal"
        description="Điền thông tin chương trình khuyến mãi mới. Nhấn Lưu khi hoàn tất."
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title="Thêm khuyến mãi mới"
      >
        <PromotionForm
          branches={optionsFrom(branchesQuery.data?.data ?? [])}
          categories={optionsFrom(categoriesQuery.data?.data ?? [])}
          onCancel={() => setFormOpen(false)}
          onSaved={() => setFormOpen(false)}
        />
      </Modal>
    </div>
  );
}
