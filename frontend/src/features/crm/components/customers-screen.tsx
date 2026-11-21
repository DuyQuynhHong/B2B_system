'use client';

import { AlertCircle, ChevronLeft, ChevronRight, Plus, Search, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes } from '@/lib/routes';

import { formatCustomerStatus } from '../crm.mapper';
import { useCustomersQuery, useGroupsQuery } from '../crm.queries';
import type { Customer, CustomerListQuery, EntityStatus } from '../crm.types';
import { CustomerForm } from './customer-form';

const defaultQuery: CustomerListQuery = { page: 1, limit: 20 };

export function CustomersScreen() {
  const [query, setQuery] = useState(defaultQuery);
  const [searchValue, setSearchValue] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const customersQuery = useCustomersQuery(query);
  const role = useAuthStore((state) => state.session?.user.role);
  const canManage = role === 'ADMIN' || role === 'MANAGER' || role === 'SALES';
  const groupsQuery = useGroupsQuery({ page: 1, limit: 100 }, canManage);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery((current) => ({ ...current, keyword: searchValue.trim() || undefined, page: 1 }));
  };

  const updateFilter = (key: 'customerGroupId' | 'status', value: string) => {
    setQuery((current) => ({
      ...current,
      [key]: value || undefined,
      page: 1,
    }));
  };

  const customers = customersQuery.data?.data ?? [];
  const meta = customersQuery.data?.meta;

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        {canManage ? (
          <Button className="sm:w-auto" onClick={() => setIsFormOpen(true)}>
            <Plus aria-hidden="true" className="mr-2 size-4" />
            Thêm khách hàng
          </Button>
        ) : null}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div
            className={`grid gap-3 ${
              canManage
                ? 'lg:grid-cols-[minmax(240px,1fr)_220px_180px]'
                : 'lg:grid-cols-[minmax(240px,1fr)_180px]'
            }`}
          >
            <form className="relative" onSubmit={submitSearch}>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-slate-400"
              />
              <Input
                aria-label="Tìm khách hàng"
                className="pl-9 pr-20"
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Tìm mã, tên, email, số điện thoại"
                type="search"
                value={searchValue}
              />
              <button
                className="absolute inset-y-0 right-1.5 my-auto h-8 rounded-lg px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                type="submit"
              >
                Tìm
              </button>
            </form>
            {canManage ? (
              <Select
                aria-label="Lọc theo nhóm khách hàng"
                onChange={(event) => updateFilter('customerGroupId', event.target.value)}
                value={query.customerGroupId ?? ''}
              >
                <option value="">Tất cả nhóm</option>
                {groupsQuery.data?.data.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </Select>
            ) : null}
            <Select
              aria-label="Lọc theo trạng thái"
              onChange={(event) => updateFilter('status', event.target.value)}
              value={query.status ?? ''}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Hoạt động</option>
              <option value="INACTIVE">Ngừng hoạt động</option>
            </Select>
          </div>
        </div>

        {customersQuery.isPending ? <CustomerTableSkeleton /> : null}

        {customersQuery.isError ? (
          <div className="grid min-h-72 place-items-center p-6 text-center">
            <div>
              <AlertCircle aria-hidden="true" className="mx-auto size-8 text-red-600" />
              <p className="mt-3 font-medium text-slate-950">Không thể tải danh sách khách hàng</p>
              <button
                className="mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800"
                onClick={() => void customersQuery.refetch()}
                type="button"
              >
                Thử lại
              </button>
            </div>
          </div>
        ) : null}

        {!customersQuery.isPending && !customersQuery.isError && customers.length === 0 ? (
          <div className="grid min-h-72 place-items-center p-6 text-center">
            <div>
              <UsersRound aria-hidden="true" className="mx-auto size-8 text-slate-400" />
              <p className="mt-3 font-medium text-slate-950">
                {query.keyword || query.customerGroupId || query.status
                  ? 'Không tìm thấy khách hàng phù hợp'
                  : 'Chưa có khách hàng'}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {query.keyword || query.customerGroupId || query.status
                  ? 'Hãy thay đổi từ khóa hoặc bộ lọc đang áp dụng.'
                  : 'Tạo khách hàng đầu tiên để bắt đầu quản lý CRM.'}
              </p>
            </div>
          </div>
        ) : null}

        {customers.length > 0 ? <CustomerTable customers={customers} /> : null}

        {meta && meta.total > 0 ? (
          <div className="flex items-center justify-between gap-4 border-t border-slate-200 px-4 py-3 sm:px-5">
            <p className="text-sm tabular-nums text-slate-500">
              <span className="hidden sm:inline">
                {(meta.page - 1) * meta.limit + 1}–{Math.min(meta.page * meta.limit, meta.total)}{' '}
                trong{' '}
              </span>
              {meta.total} khách hàng
            </p>
            {meta.totalPages > 1 ? (
              <nav aria-label="Phân trang" className="flex items-center gap-1">
                <button
                  aria-label="Trang trước"
                  className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  disabled={meta.page <= 1}
                  onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))}
                  type="button"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <span className="px-2 text-sm tabular-nums text-slate-600">
                  {meta.page} / {meta.totalPages}
                </span>
                <button
                  aria-label="Trang sau"
                  className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))}
                  type="button"
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </nav>
            ) : null}
          </div>
        ) : null}
      </section>

      <Modal
        description="Mã khách hàng không thể thay đổi sau khi tạo."
        open={isFormOpen}
        title="Thêm khách hàng"
        onClose={() => setIsFormOpen(false)}
      >
        <CustomerForm
          onCancel={() => setIsFormOpen(false)}
          onSuccess={() => setIsFormOpen(false)}
        />
      </Modal>
    </>
  );
}

function CustomerTable({ customers }: { customers: Customer[] }) {
  return (
    <>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3">Mã</th>
              <th className="px-5 py-3">Khách hàng</th>
              <th className="px-5 py-3">Liên hệ</th>
              <th className="px-5 py-3">Nhóm</th>
              <th className="px-5 py-3">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {customers.map((customer) => (
              <tr className="hover:bg-slate-50" key={customer.id}>
                <td className="px-5 py-4 font-medium text-slate-700">{customer.code}</td>
                <td className="max-w-80 px-5 py-4">
                  <Link
                    className="font-medium text-slate-950 hover:text-blue-700"
                    href={appRoutes.crmCustomer(customer.id)}
                  >
                    {customer.name}
                  </Link>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {customer.email ?? 'Chưa có email'}
                  </p>
                </td>
                <td className="px-5 py-4 text-slate-600">{customer.phone ?? 'Chưa có'}</td>
                <td className="px-5 py-4 text-slate-600">
                  {customer.customerGroup?.name ?? 'Chưa phân nhóm'}
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={customer.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-slate-100 sm:hidden">
        {customers.map((customer) => (
          <Link
            className="block p-4 hover:bg-slate-50"
            href={appRoutes.crmCustomer(customer.id)}
            key={customer.id}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-950">{customer.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {customer.code} · {customer.phone ?? 'Chưa có SĐT'}
                </p>
              </div>
              <StatusBadge status={customer.status} />
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: EntityStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
        status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {formatCustomerStatus(status)}
    </span>
  );
}

function CustomerTableSkeleton() {
  return (
    <div className="space-y-3 p-4 sm:p-5" role="status">
      <span className="sr-only">Đang tải khách hàng...</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div
          className="h-12 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none"
          key={index}
        />
      ))}
    </div>
  );
}
