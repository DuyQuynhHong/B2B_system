'use client';

import { useActionConfirmation } from '@/components/ui/action-feedback';

import Link from 'next/link';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { appRoutes } from '@/lib/routes';
import { MoneyInput } from '@/components/ui/money-input';
import {
  ArrowDownUp,
  ChevronDown,
  Download,
  LoaderCircle,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';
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
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';
import { dataFileActionsEnabled } from '@/lib/data-file-actions';

const defaultQuery: CustomerListQuery = {
  page: 1,
  limit: 10,
  sort: 'createdAt',
  direction: 'desc',
};

export function CustomersScreen() {
  const columns = useTableColumns({
    code: 'Mã KH',
    name: 'Tên khách hàng',
    gender: 'Giới tính',
    address: 'Địa chỉ',
    spent: 'Tổng chi tiêu',
    createdAt: 'Ngày tạo',
  });
  const [query, setQuery] = useState(defaultQuery);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [form, setForm] = useState<Customer | 'new' | null>(null);
  const confirmAction = useActionConfirmation();
  const [selected, setSelected] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const workspaceFilters = useWorkspaceLocationFilters();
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
      const file = await crmApi.exportCustomers({ ...query, ...workspaceFilters });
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
    <div className="catalog-list ikiot-inner-page staffs-page customers-page">
      <CatalogListHeading
        scoped
        title="Khách hàng"
        section="CRM"
        description="Quản lý danh sách khách hàng và lịch sử mua hàng"
        actions={
          <>
            {dataFileActionsEnabled && canExport ? (
              <button
                className="btn"
                disabled={exporting}
                onClick={() => void exportFile()}
                type="button"
              >
                {exporting ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Download aria-hidden="true" />
                )}
                Xuất file
              </button>
            ) : null}
            {canManage ? (
              <button className="btn btn-primary" onClick={() => setForm('new')} type="button">
                <Plus aria-hidden="true" />
                Thêm khách hàng
              </button>
            ) : null}
          </>
        }
      />

      <TableToolbar columns={columns} filtersClassName="customers-filters catalog-list-filters">
        <div className="customer-search catalog-list-search">
          <Search aria-hidden="true" />
          <input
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
        <SearchFilter
          ariaLabel="Lọc giới tính"
          onChange={(value) => filter('gender', value)}
          options={[
            { value: '', label: 'Giới tính' },
            { value: 'MALE', label: 'Nam' },
            { value: 'FEMALE', label: 'Nữ' },
            { value: 'OTHER', label: 'Khác' },
          ]}
          value={query.gender ?? ''}
        />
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
            <MoneyInput
              className="input"
              aria-label="Chi tiêu từ"
              placeholder="Chi tiêu từ"
              value={query.minSpent ?? ''}
              onValueChange={(rawValue) => filter('minSpent', rawValue)}
            />
            <span>đ</span>
          </label>
          <span>–</span>
          <label>
            <MoneyInput
              className="input"
              aria-label="Chi tiêu đến"
              placeholder="Đến"
              value={query.maxSpent ?? ''}
              onValueChange={(rawValue) => filter('maxSpent', rawValue)}
            />
            <span>đ</span>
          </label>
        </div>
        <button
          aria-label="Bộ lọc bổ sung"
          aria-expanded={showFilters}
          className="btn"
          onClick={() => setShowFilters(!showFilters)}
          type="button"
        >
          <SlidersHorizontal aria-hidden="true" size={16} /> Lọc nâng cao
        </button>
      </TableToolbar>
      {showFilters ? (
        <div className="customers-extra-filters">
          <SearchFilter
            ariaLabel="Trạng thái"
            onChange={(value) => filter('status', value)}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'Hoạt động' },
              { value: 'INACTIVE', label: 'Ngừng hoạt động' },
            ]}
            value={query.status ?? ''}
          />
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
      {dataFileActionsEnabled && exportError ? (
        <p className="error-block" role="alert">
          {exportError}
        </p>
      ) : null}

      <section
        aria-label="Danh sách khách hàng"
        className="catalog-list-table-wrap customers-table-wrap"
        aria-busy={customersQuery.isFetching}
      >
        <table className="catalog-list-table customers-table">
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
                  {...columns.cell(column)}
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
              <th {...columns.cell('gender')} className="customers-gender-column">
                {columns.label('gender')}
              </th>
              <th {...columns.cell('address')} className="customers-address-column">
                {columns.label('address')}
              </th>
              <th {...columns.cell('spent')}>{columns.label('spent')}</th>
              <th
                {...columns.cell('createdAt')}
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
                <DetailTableRow
                  className={`customer-row ${expandedId === customer.id ? 'is-expanded' : ''}`}
                  href={appRoutes.crmCustomer(customer.id)}
                >
                  <td className="customers-checkbox-cell" data-row-action>
                    <input
                      aria-label={`Chọn ${customer.name}`}
                      type="checkbox"
                      checked={selected.includes(customer.id)}
                      onChange={() => toggleSelected(customer.id)}
                    />
                  </td>
                  <td {...columns.cell('code')} className="customer-code">
                    <Link className="hover:underline" href={appRoutes.crmCustomer(customer.id)}>
                      {customer.code}
                    </Link>
                  </td>
                  <td {...columns.cell('name')} className="customer-name-cell">
                    <Link href={appRoutes.crmCustomer(customer.id)} title={customer.name}>
                      {customer.name}
                    </Link>
                    <small>{customer.phone || 'Chưa có số điện thoại'}</small>
                  </td>
                  <td {...columns.cell('gender')} className="customers-gender-column">
                    <GenderBadge gender={customer.gender} />
                  </td>
                  <td {...columns.cell('address')} className="customers-address-column">
                    <span title={customer.address ?? ''}>{customer.address || '–'}</span>
                  </td>
                  <td {...columns.cell('spent')} className="customer-money">
                    {customerMoney(customer.totalSpent ?? 0)}
                  </td>
                  <td {...columns.cell('createdAt')} className="customers-date-column">
                    {customerDate(customer.createdAt)}
                  </td>
                  <td>
                    <button
                      aria-controls={
                        expandedId === customer.id ? `customer-detail-${customer.id}` : undefined
                      }
                      aria-expanded={expandedId === customer.id}
                      aria-label={`Xem nhanh ${customer.name}`}
                      className="icon-button"
                      onClick={() =>
                        setExpandedId((current) => (current === customer.id ? null : customer.id))
                      }
                      type="button"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={`customer-row-chevron ${expandedId === customer.id ? 'is-open' : ''}`}
                      />
                    </button>
                  </td>
                </DetailTableRow>
                {expandedId === customer.id ? (
                  <tr className="customer-detail-row">
                    <td colSpan={columns.span(2)}>
                      <div id={`customer-detail-${customer.id}`}>
                        <CustomerInlineDetail
                          customer={customer}
                          canManage={canManage}
                          onEdit={() => setForm(customer)}
                          onDelete={() =>
                            confirmAction({
                              title: 'Xóa khách hàng?',
                              description: `Khách hàng “${customer.name}” sẽ bị xóa vĩnh viễn.`,
                              onConfirm: async () => {
                                await deleteMutation.mutateAsync(customer.id);
                                setExpandedId(null);
                              },
                            })
                          }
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

      <PaginationFooter
        ariaLabel="Phân trang khách hàng"
        isLoading={customersQuery.isFetching}
        onPageSizeChange={(limit) => setQuery((current) => ({ ...current, page: 1, limit }))}
        page={query.page}
        pageSize={query.limit}
        pageSizeOptions={[10, 20, 50, 100]}
        setPage={(page) => setQuery((current) => ({ ...current, page }))}
        total={total}
        totalLabel="khách hàng"
        totalPages={pages}
      />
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
      </div>
    </div>
  );
}
