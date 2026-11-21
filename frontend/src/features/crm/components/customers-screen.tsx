'use client';

import {
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  LoaderCircle,
  Plus,
  Search,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useAuthStore } from '@/features/auth/auth.store';
import { crmApi } from '../crm.api';
import { useCustomersQuery, useDeleteCustomerMutation } from '../crm.queries';
import type { Customer, CustomerListQuery } from '../crm.types';
import { CustomerForm } from './customer-form';
import {
  CustomerInlineDetail,
  customerDate,
  customerMoney,
  GenderBadge,
} from './customer-inline-detail';
import { MutationError } from './mutation-error';

const defaultQuery: CustomerListQuery = {
  page: 1,
  limit: 10,
  sort: 'createdAt',
  direction: 'desc',
};

export function CustomersScreen() {
  const [query, setQuery] = useState(defaultQuery);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [form, setForm] = useState<Customer | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const customersQuery = useCustomersQuery(query);
  const deleteMutation = useDeleteCustomerMutation();
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const canManage = Boolean(permissions?.includes('customers.write'));
  const canExport = Boolean(permissions?.includes('customers.export'));
  const customers = customersQuery.data?.data ?? [];
  const meta = customersQuery.data?.meta;
  const total = meta?.total ?? 0;
  const pages = Math.max(1, meta?.totalPages ?? 1);
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) =>
        current.keyword === (search.trim() || undefined)
          ? current
          : { ...current, keyword: search.trim() || undefined, page: 1 },
      );
    }, 300);

    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelected([]);
    setExpandedId(null);
  }, [query]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selected.length > 0 && selected.length < customers.length;
    }
  }, [selected.length, customers.length]);

  useEffect(() => {
    if (meta && meta.page > Math.max(1, meta.totalPages)) {
      setQuery((current) => ({ ...current, page: Math.max(1, meta.totalPages) }));
    }
  }, [meta]);

  const filter = (key: keyof CustomerListQuery, value: string) => {
    setQuery((current) => ({ ...current, [key]: value || undefined, page: 1 }));
  };
  const sort = (column: CustomerListQuery['sort']) => {
    setQuery((current) => ({
      ...current,
      sort: column,
      direction: current.sort === column && current.direction === 'asc' ? 'desc' : 'asc',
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
  const exportFile = async () => {
    setExporting(true);
    setExportError('');

    try {
      const file = await crmApi.exportCustomers(query);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'khach-hang.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError('Không thể xuất file. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };
  const activeFilters = Boolean(
    query.keyword ||
    query.gender ||
    query.from ||
    query.to ||
    query.minSpent ||
    query.maxSpent ||
    query.status,
  );
  const invalidRange = Boolean(
    (query.from && query.to && query.from > query.to) ||
    (query.minSpent && query.maxSpent && Number(query.minSpent) > Number(query.maxSpent)),
  );

  return (
    <div className="customers-page">
      <div className="customers-heading">
        <div>
          <nav aria-label="Đường dẫn" className="customers-breadcrumb">
            <Link href="/dashboard">Trang chủ</Link>
            <ChevronRight aria-hidden="true" />
            <span>CRM</span>
            <ChevronRight aria-hidden="true" />
            <span aria-current="page">Khách hàng</span>
          </nav>
          <h1>Khách hàng</h1>
          <p>Quản lý danh sách khách hàng và lịch sử mua hàng</p>
        </div>
        <div className="customers-actions">
          {canExport ? (
            <Button
              className="customer-button customer-button-secondary"
              disabled={exporting}
              onClick={() => void exportFile()}
            >
              {exporting ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Download aria-hidden="true" />
              )}
              Xuất file
            </Button>
          ) : null}
          {canManage ? (
            <Button className="customer-button" onClick={() => setForm('new')}>
              <Plus aria-hidden="true" />
              Thêm khách hàng
            </Button>
          ) : null}
        </div>
      </div>

      <div className="customers-filters">
        <div className="customer-search">
          <Search aria-hidden="true" />
          <Input
            aria-label="Tìm tên, số điện thoại, mã khách hàng"
            type="search"
            placeholder="Tìm tên, SĐT, mã KH..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search ? (
            <button aria-label="Xóa tìm kiếm" onClick={() => setSearch('')} type="button">
              <X />
            </button>
          ) : null}
        </div>
        <Select
          aria-label="Lọc giới tính"
          value={query.gender ?? ''}
          onChange={(event) => filter('gender', event.target.value)}
        >
          <option value="">Giới tính</option>
          <option value="MALE">Nam</option>
          <option value="FEMALE">Nữ</option>
          <option value="OTHER">Khác</option>
        </Select>
        <div className="customers-filter-range">
          <Input
            aria-label="Ngày tạo từ"
            type="date"
            value={query.from ?? ''}
            max={query.to}
            onChange={(event) => filter('from', event.target.value)}
          />
          <span>–</span>
          <Input
            aria-label="Ngày tạo đến"
            type="date"
            value={query.to ?? ''}
            min={query.from}
            onChange={(event) => filter('to', event.target.value)}
          />
        </div>
        <div className="customers-filter-range customers-spend-range">
          <label>
            <Input
              aria-label="Chi tiêu từ"
              type="number"
              min="0"
              placeholder="Chi tiêu từ"
              value={query.minSpent ?? ''}
              onChange={(event) => filter('minSpent', event.target.value)}
            />
            <span>đ</span>
          </label>
          <span>–</span>
          <label>
            <Input
              aria-label="Chi tiêu đến"
              type="number"
              min="0"
              placeholder="Đến"
              value={query.maxSpent ?? ''}
              onChange={(event) => filter('maxSpent', event.target.value)}
            />
            <span>đ</span>
          </label>
        </div>
        <button
          aria-label="Bộ lọc bổ sung"
          aria-expanded={showFilters}
          className={`customer-filter-button ${showFilters ? 'is-active' : ''}`}
          onClick={() => setShowFilters(!showFilters)}
          type="button"
        >
          <Filter aria-hidden="true" />
        </button>
      </div>
      {showFilters ? (
        <div className="customers-extra-filters">
          <Select
            aria-label="Trạng thái"
            value={query.status ?? ''}
            onChange={(event) => filter('status', event.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="INACTIVE">Ngừng hoạt động</option>
          </Select>
          <button className="customer-text-button" onClick={resetFilters} type="button">
            Xóa bộ lọc
          </button>
        </div>
      ) : null}
      {invalidRange ? (
        <p className="error-block" role="alert">
          Giá trị bắt đầu phải nhỏ hơn hoặc bằng giá trị kết thúc.
        </p>
      ) : null}
      {activeFilters || selected.length ? (
        <div className="customers-filter-summary">
          <span>
            {selected.length ? `Đã chọn ${selected.length} khách hàng` : 'Đang áp dụng bộ lọc'}
          </span>
          {activeFilters ? (
            <button className="customer-text-button" onClick={resetFilters} type="button">
              Xóa bộ lọc
            </button>
          ) : null}
        </div>
      ) : null}
      {exportError ? (
        <p className="error-block" role="alert">
          {exportError}
        </p>
      ) : null}

      <section
        aria-label="Danh sách khách hàng"
        className="customers-table-wrap"
        aria-busy={customersQuery.isFetching}
      >
        <table className="customers-table">
          <thead>
            <tr>
              <th className="customers-checkbox-cell">
                {customers.length ? (
                  <input
                    ref={selectAllRef}
                    aria-label="Chọn tất cả khách hàng trên trang"
                    type="checkbox"
                    checked={selected.length === customers.length}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked ? customers.map((customer) => customer.id) : [],
                      )
                    }
                  />
                ) : null}
              </th>
              {(['code', 'name'] as const).map((column) => (
                <th
                  key={column}
                  aria-sort={
                    query.sort === column
                      ? query.direction === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button type="button" onClick={() => sort(column)}>
                    {column === 'code' ? 'Mã KH' : 'Tên khách hàng'}
                    <ArrowDownUp aria-hidden="true" />
                  </button>
                </th>
              ))}
              <th className="customers-gender-column">Giới tính</th>
              <th className="customers-address-column">Địa chỉ</th>
              <th>Tổng chi tiêu</th>
              <th
                className="customers-date-column"
                aria-sort={
                  query.sort === 'createdAt'
                    ? query.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <button type="button" onClick={() => sort('createdAt')}>
                  Ngày tạo
                  <ArrowDownUp aria-hidden="true" />
                </button>
              </th>
              <th>
                <span className="sr-only">Chi tiết</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <Fragment key={customer.id}>
                <tr
                  className={`customer-row ${expandedId === customer.id ? 'is-expanded' : ''}`}
                  onClick={() => setExpandedId(expandedId === customer.id ? null : customer.id)}
                >
                  <td
                    className="customers-checkbox-cell"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      aria-label={`Chọn ${customer.name}`}
                      type="checkbox"
                      checked={selected.includes(customer.id)}
                      onChange={() => toggleSelected(customer.id)}
                    />
                  </td>
                  <td className="customer-code">{customer.code}</td>
                  <td className="customer-name-cell">
                    <button
                      type="button"
                      aria-expanded={expandedId === customer.id}
                      aria-controls={`customer-detail-${customer.id}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setExpandedId(expandedId === customer.id ? null : customer.id);
                      }}
                      title={customer.name}
                    >
                      {customer.name}
                    </button>
                    <small>{customer.phone || 'Chưa có số điện thoại'}</small>
                    <span className="customer-mobile-code">{customer.code}</span>
                  </td>
                  <td className="customers-gender-column">
                    <GenderBadge gender={customer.gender} />
                  </td>
                  <td className="customers-address-column">
                    <span title={customer.address ?? ''}>{customer.address || '–'}</span>
                  </td>
                  <td className="customer-money">{customerMoney(customer.totalSpent ?? 0)}</td>
                  <td className="customers-date-column">{customerDate(customer.createdAt)}</td>
                  <td>
                    <ChevronDown
                      aria-hidden="true"
                      className={`customer-row-chevron ${expandedId === customer.id ? 'is-open' : ''}`}
                    />
                  </td>
                </tr>
                {expandedId === customer.id ? (
                  <tr className="customer-detail-row">
                    <td colSpan={8}>
                      <div id={`customer-detail-${customer.id}`}>
                        <CustomerInlineDetail
                          customer={customer}
                          canManage={canManage}
                          onEdit={() => setForm(customer)}
                          onDelete={() => {
                            deleteMutation.reset();
                            setDeleting(customer);
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
        {customersQuery.isPending ? (
          <div className="customer-table-state" role="status">
            <LoaderCircle className="animate-spin" />
            Đang tải khách hàng...
          </div>
        ) : customersQuery.isError ? (
          <div className="customer-table-state" role="alert">
            <p>Không thể tải danh sách khách hàng.</p>
            <button
              className="customer-text-button"
              type="button"
              onClick={() => void customersQuery.refetch()}
            >
              Thử lại
            </button>
          </div>
        ) : !customers.length ? (
          <div className="customer-table-state">
            <p>{activeFilters ? 'Không tìm thấy khách hàng phù hợp' : 'Chưa có khách hàng'}</p>
            <span>
              {activeFilters
                ? 'Thử thay đổi từ khóa hoặc bộ lọc.'
                : 'Thêm khách hàng đầu tiên để bắt đầu quản lý.'}
            </span>
            {activeFilters ? (
              <button className="customer-text-button" type="button" onClick={resetFilters}>
                Xóa bộ lọc
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      <footer className="customers-pagination">
        <label>
          Hiển thị
          <Select
            aria-label="Số khách hàng mỗi trang"
            value={query.limit}
            onChange={(event) =>
              setQuery((current) => ({ ...current, page: 1, limit: Number(event.target.value) }))
            }
          >
            {[10, 20, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </label>
        <span className="customers-page-count">
          {total
            ? `Hiển thị ${(query.page - 1) * query.limit + 1}–${Math.min(query.page * query.limit, total)} / ${total} khách hàng`
            : '0 khách hàng'}
        </span>
        <nav aria-label="Phân trang khách hàng">
          <span>
            Trang{' '}
            <strong>
              {query.page} / {pages}
            </strong>
          </span>
          <button
            className="customer-page-button"
            disabled={query.page <= 1 || customersQuery.isFetching}
            onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))}
            type="button"
          >
            Trước
          </button>
          <button
            className="customer-page-button"
            disabled={query.page >= pages || customersQuery.isFetching}
            onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))}
            type="button"
          >
            Tiếp
          </button>
        </nav>
      </footer>
      <div className="customer-modal-scope">
        <Modal
          open={form !== null}
          title={form === 'new' ? 'Thêm khách hàng mới' : 'Chỉnh sửa khách hàng'}
          description={
            form === 'new'
              ? 'Điền thông tin khách hàng mới. Nhấn Lưu khi hoàn tất.'
              : 'Cập nhật thông tin khách hàng. Mã khách hàng được giữ nguyên.'
          }
          onClose={() => setForm(null)}
        >
          {form ? (
            <CustomerForm
              key={form === 'new' ? 'new' : form.id}
              customer={form === 'new' ? null : form}
              onCancel={() => setForm(null)}
              onSuccess={() => setForm(null)}
            />
          ) : null}
        </Modal>
        <Modal
          open={deleting !== null}
          title="Xóa khách hàng?"
          description={`Bạn có chắc muốn xóa ${deleting?.name ?? ''}? Thao tác này không thể hoàn tác.`}
          onClose={() => {
            if (!deleteMutation.isPending) {
              setDeleting(null);
            }
          }}
        >
          <MutationError error={deleteMutation.error} />
          <div className="customer-form-actions">
            <Button
              className="customer-button customer-button-secondary"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleting(null)}
            >
              Hủy
            </Button>
            <Button
              className="customer-button customer-button-danger"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleting) {
                  deleteMutation.mutate(deleting.id, {
                    onSuccess: () => {
                      setDeleting(null);
                      setExpandedId(null);
                    },
                  });
                }
              }}
            >
              {deleteMutation.isPending ? 'Đang xóa...' : 'Xóa khách hàng'}
            </Button>
          </div>
        </Modal>
      </div>
    </div>
  );
}
