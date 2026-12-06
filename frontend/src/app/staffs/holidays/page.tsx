'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import {
  CalendarDays,
  Check,
  Edit3,
  LoaderCircle,
  Plus,
  Power,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { staffDate } from '@/app/staff/staff-workspace';

import { SearchFilter } from '@/components/ui/search-filter';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { notify } from '@/components/ui/action-feedback';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { useCurrentUserQuery } from '@/features/auth/auth.queries';
import { canManageHolidays } from '@/features/workspace/holiday-access';
import {
  createResource,
  listResource,
  postResourceAction,
  type RetailRecord,
  updateResource,
} from '@/features/workspace/retail.api';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

const EMPTY_FORM = { name: '', holidayDate: '', description: '' };

function formatDate(value: unknown) {
  return new Date(String(value)).toLocaleDateString('vi-VN', { timeZone: 'UTC' });
}

export default function StaffHolidaysPage() {
  const sessionUser = useAuthStore((state) => state.session?.user);
  const currentUser = useCurrentUserQuery();
  const user = currentUser.data ?? sessionUser;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Ngày lễ">
      {canManageHolidays(user) ? (
        <HolidaySettings canWrite={user?.permissions.includes('holidays.write') === true} />
      ) : (
        <p className="error-block" role="alert">
          Chỉ quản lý tổng được quản lý ngày lễ.
        </p>
      )}
    </ProtectedAuthShell>
  );
}

function HolidaySettings({ canWrite }: { canWrite: boolean }) {
  const columns = useTableColumns(
    {
      date: 'Ngày',
      name: 'Tên',
      source: 'Nguồn',
      status: 'Trạng thái',
      actions: 'Thao tác',
    },
    canWrite ? [] : ['actions'],
  );
  const currentYear = staffDate().slice(0, 4);
  const [open, setOpen] = useState(false);
  const [selectedHoliday, setSelectedHoliday] = useState<RetailRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState('');
  const [year, setYear] = useState(currentYear);
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const client = useQueryClient();
  const isActive = status === 'ALL' ? undefined : String(status === 'ACTIVE');

  const holidays = useQuery({
    queryKey: ['holidays', year, page, pageSize, search.trim(), isActive],
    queryFn: () =>
      listResource('holidays', {
        from: `${year}-01-01`,
        to: `${year}-12-31`,
        keyword: search.trim() || undefined,
        isActive,
        sort: 'holidayDate',
        direction: 'asc',
        page,
        limit: pageSize,
      }),
  });
  const rows = holidays.data?.data ?? [];

  const refreshCalendars = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['holidays'] }),
      client.invalidateQueries({ queryKey: ['staff-attendance'] }),
    ]);

  const sync = useMutation({
    mutationFn: () => postResourceAction<{ year: number; added: number }>('/holidays/sync-vietnam'),
    onSuccess: ({ year }) => {
      setYear(String(year));
      setStatus('ALL');
      setPage(1);
      setSearch('');
      notify('Đã đồng bộ ngày lễ Việt Nam năm ' + year);

      return refreshCalendars();
    },
    onError: (error) => notify(error.message, 'error'),
  });

  const save = useMutation({
    mutationFn: () =>
      selectedHoliday
        ? updateResource('holidays', selectedHoliday.id, form)
        : createResource('holidays', form),
    onSuccess: async () => {
      setOpen(false);
      setSelectedHoliday(null);
      setForm(EMPTY_FORM);
      notify(selectedHoliday ? 'Cập nhật ngày lễ thành công.' : 'Tạo ngày lễ thành công.');
      await refreshCalendars();
    },
  });
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      updateResource('holidays', id, { isActive: active }),
    onSuccess: async (_, { active }) => {
      if (isActive !== undefined && rows.length === 1 && page > 1) {
        setPage(page - 1);
      }

      notify(active ? 'Bật ngày lễ thành công.' : 'Tắt ngày lễ thành công.');
      await refreshCalendars();
    },
    onError: (error) => notify(error.message, 'error'),
  });

  const openEditor = (holiday?: RetailRecord) => {
    setSelectedHoliday(holiday ?? null);
    setForm(
      holiday
        ? {
            name: String(holiday.name ?? ''),
            holidayDate: String(holiday.holidayDate ?? '').slice(0, 10),
            description: String(holiday.description ?? ''),
          }
        : EMPTY_FORM,
    );
    setOpen(true);
  };

  return (
    <>
      <div className="ikiot-inner-page staffs-page holidays-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          <a className="breadcrumb-home" href="/staffs">
            Nhân viên
          </a>
          <span>›</span>
          Ngày lễ
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Ngày lễ</h1>
            <p className="text-sm text-muted">
              Đánh dấu ngày lễ trên lịch làm việc và lịch chấm công.
            </p>
          </div>
          {canWrite ? (
            <div className="ikiot-heading-actions">
              <button
                aria-busy={sync.isPending}
                className="btn rounded-full disabled:cursor-wait disabled:opacity-50"
                disabled={sync.isPending}
                onClick={() => sync.mutate()}
                type="button"
              >
                {sync.isPending ? (
                  <LoaderCircle
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <RefreshCw className="size-4" aria-hidden="true" />
                )}
                Sync VN năm hiện tại
              </button>
              <button className="btn btn-primary" onClick={() => openEditor()} type="button">
                <Plus className="size-4" />
                Thêm ngày lễ
              </button>
            </div>
          ) : null}
        </div>

        <TableToolbar columns={columns} filtersClassName="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search className="size-4" />
            <input
              aria-label="Tìm ngày lễ"
              maxLength={200}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên ngày lễ..."
              value={search}
            />
          </label>
          <SearchFilter
            ariaLabel="Lọc theo năm"
            onChange={(value) => {
              setYear(value);
              setPage(1);
            }}
            options={Array.from({ length: 12 }, (_, index) =>
              String(Number(currentYear) + 5 - index),
            )}
            triggerClassName="ikiot-filter staffs-filter"
            value={year}
          />
          <SearchFilter
            ariaLabel="Lọc theo trạng thái ngày lễ"
            onChange={(value) => {
              setStatus(
                value === 'Đang áp dụng' ? 'ACTIVE' : value === 'Đã tắt' ? 'INACTIVE' : 'ALL',
              );
              setPage(1);
            }}
            options={['Tất cả trạng thái', 'Đang áp dụng', 'Đã tắt']}
            triggerClassName="ikiot-filter staffs-filter"
            value={
              status === 'ACTIVE'
                ? 'Đang áp dụng'
                : status === 'INACTIVE'
                  ? 'Đã tắt'
                  : 'Tất cả trạng thái'
            }
          />
        </TableToolbar>

        <section className="ikiot-report-card staffs-card holidays-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table holidays-table">
              <thead>
                <tr>
                  <th {...columns.cell('date')}>{columns.label('date')}</th>
                  <th {...columns.cell('name')}>{columns.label('name')}</th>
                  <th {...columns.cell('source')}>{columns.label('source')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                  {canWrite ? (
                    <th {...columns.cell('actions')} className="text-right">
                      {columns.label('actions')}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((holiday) => {
                  const active = holiday.isActive === true;

                  return (
                    <DetailTableRow
                      key={holiday.id}
                      onOpen={canWrite ? () => openEditor(holiday) : undefined}
                    >
                      <td {...columns.cell('date')}>{formatDate(holiday.holidayDate)}</td>
                      <td {...columns.cell('name')}>{String(holiday.name ?? '')}</td>
                      <td {...columns.cell('source')}>
                        <span className="inline-block whitespace-nowrap rounded-full border border-border px-2 py-0.5 text-xs">
                          {holiday.source === 'GOOGLE_CALENDAR' ? 'Google Calendar' : 'Thủ công'}
                        </span>
                      </td>
                      <td {...columns.cell('status')}>
                        <span
                          className={`inline-block whitespace-nowrap rounded-full px-2 py-1 text-xs ${active ? 'bg-primary text-primary-foreground' : 'bg-surface-hover text-muted'}`}
                        >
                          {active ? 'Đang áp dụng' : 'Đã tắt'}
                        </span>
                      </td>
                      {canWrite ? (
                        <td {...columns.cell('actions')}>
                          <div className="flex justify-end gap-2">
                            <button
                              className="btn"
                              onClick={() => openEditor(holiday)}
                              type="button"
                            >
                              <Edit3 className="size-4" />
                              Sửa
                            </button>
                            <button
                              className="btn"
                              disabled={toggle.isPending}
                              onClick={() => toggle.mutate({ id: holiday.id, active: !active })}
                              type="button"
                            >
                              <Power className="size-4" />
                              {active ? 'Tắt' : 'Bật'}
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </DetailTableRow>
                  );
                })}
              </tbody>
            </table>
            {holidays.isError ? (
              <div className="error-block m-4" role="alert">
                {holidays.error.message}
                <button
                  className="ml-2 underline"
                  onClick={() => void holidays.refetch()}
                  type="button"
                >
                  Thử lại
                </button>
              </div>
            ) : !rows.length && !holidays.isPending ? (
              <div className="empty-state">
                <CalendarDays className="mx-auto mb-2 size-8" />
                Không có ngày lễ phù hợp.
              </div>
            ) : null}
          </div>
        </section>

        <PaginationFooter
          isLoading={holidays.isFetching}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={holidays.data?.meta?.total ?? 0}
          totalLabel="ngày lễ"
          totalPages={holidays.data?.meta?.totalPages ?? 1}
        />
      </div>

      <Modal
        onClose={() => setOpen(false)}
        open={open}
        title={selectedHoliday ? 'Sửa ngày lễ' : 'Thêm ngày lễ'}
      >
        <div className="space-y-4">
          <div className="field">
            <label htmlFor="holiday-date">
              Ngày
              <RequiredMark />
            </label>
            <input
              className="input"
              id="holiday-date"
              aria-required="true"
              onChange={(event) => setForm({ ...form, holidayDate: event.target.value })}
              type="date"
              value={form.holidayDate}
            />
          </div>
          <div className="field">
            <label htmlFor="holiday-name">
              Tên ngày lễ
              <RequiredMark />
            </label>
            <input
              className="input"
              id="holiday-name"
              aria-required="true"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Ví dụ: Quốc khánh"
              value={form.name}
            />
          </div>
        </div>
        {save.isError ? (
          <p className="field-error" role="alert">
            {save.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!form.name.trim() || !form.holidayDate || save.isPending}
            onClick={() => save.mutate()}
            type="button"
          >
            <Check className="size-4" />
            {save.isPending ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </Modal>
    </>
  );
}
