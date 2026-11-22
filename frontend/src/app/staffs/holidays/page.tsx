'use client';

import { CalendarDays, Check, Edit3, Power, Plus, RefreshCw, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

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

const EMPTY_FORM = { name: '', holidayDate: '', description: '' };

function formatDate(value: unknown) {
  return new Date(String(value)).toLocaleDateString('vi-VN');
}

export default function StaffHolidaysPage() {
  const [open, setOpen] = useState(false);
  const [selectedHoliday, setSelectedHoliday] = useState<RetailRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [status, setStatus] = useState('ALL');
  const [openFilter, setOpenFilter] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [disabledIds, setDisabledIds] = useState<string[]>([]);
  const [toast, setToast] = useState('');
  const client = useQueryClient();

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeout = window.setTimeout(() => setToast(''), 3500);

    return () => window.clearTimeout(timeout);
  }, [toast]);
  const holidays = useQuery({
    queryKey: ['holidays', year, page, pageSize],
    queryFn: () =>
      listResource('holidays', {
        from: `${year}-01-01`,
        to: `${year}-12-31`,
        page,
        limit: pageSize,
      }),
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
      setToast(selectedHoliday ? 'Cập nhật ngày lễ thành công.' : 'Tạo ngày lễ thành công.');
      await client.invalidateQueries({ queryKey: ['holidays'] });
    },
  });
  const filteredHolidays = useMemo(
    () =>
      (holidays.data?.data ?? []).filter((holiday) => {
        const active = !disabledIds.includes(holiday.id);

        return (
          String(holiday.name ?? '')
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (status === 'ALL' || (status === 'ACTIVE' ? active : !active))
        );
      }),
    [disabledIds, holidays.data?.data, search, status],
  );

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

  const toggleHoliday = (holiday: RetailRecord) => {
    const disabled = disabledIds.includes(holiday.id);

    setDisabledIds((current) =>
      disabled ? current.filter((id) => id !== holiday.id) : [...current, holiday.id],
    );
    setToast(disabled ? 'Bật ngày lễ thành công.' : 'Tắt ngày lễ thành công.');
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Ngày lễ">
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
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
            <p className="text-sm text-muted">Quản lý ngày lễ và lịch nghỉ của cửa hàng</p>
          </div>
          <div className="ikiot-heading-actions">
            <button className="btn" type="button">
              <RefreshCw className="size-4" />
              Sync VN năm hiện tại
            </button>
            <button className="btn btn-primary" onClick={() => openEditor()} type="button">
              <Plus className="size-4" />
              Thêm ngày lễ
            </button>
          </div>
        </div>

        <div className="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search className="size-4" />
            <input
              aria-label="Tìm ngày lễ"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm theo tên ngày lễ..."
              value={search}
            />
          </label>
          <DropdownFilter
            onChange={(value) => {
              setYear(value);
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 0 ? null : 0)}
            open={openFilter === 0}
            options={Array.from({ length: 12 }, (_, index) =>
              String(new Date().getFullYear() + 5 - index),
            )}
            triggerClassName="ikiot-filter staffs-filter"
            value={year}
          />
          <DropdownFilter
            onChange={(value) => {
              setStatus(
                value === 'Đang áp dụng' ? 'ACTIVE' : value === 'Đã tắt' ? 'INACTIVE' : 'ALL',
              );
              setPage(1);
              setOpenFilter(null);
            }}
            onToggle={() => setOpenFilter(openFilter === 1 ? null : 1)}
            open={openFilter === 1}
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
        </div>

        <section className="ikiot-report-card staffs-card holidays-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table holidays-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Tên</th>
                  <th>Nguồn</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredHolidays.map((holiday) => {
                  const active = !disabledIds.includes(holiday.id);

                  return (
                    <tr key={holiday.id}>
                      <td>{formatDate(holiday.holidayDate)}</td>
                      <td>{String(holiday.name ?? '')}</td>
                      <td>
                        <span className="rounded-full border px-2 py-1 text-xs">
                          Google Calendar
                        </span>
                      </td>
                      <td>
                        <span className="rounded-full bg-primary px-2 py-1 text-xs text-primary-foreground">
                          {active ? 'Đang áp dụng' : 'Đã tắt'}
                        </span>
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <button className="btn" onClick={() => openEditor(holiday)} type="button">
                            <Edit3 className="size-4" />
                            Sửa
                          </button>
                          <button
                            className="btn"
                            onClick={() => toggleHoliday(holiday)}
                            type="button"
                          >
                            <Power className="size-4" />
                            {active ? 'Tắt' : 'Bật'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!filteredHolidays.length && !holidays.isLoading ? (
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
            <label htmlFor="holiday-date">Ngày</label>
            <input
              className="input"
              id="holiday-date"
              onChange={(event) => setForm({ ...form, holidayDate: event.target.value })}
              type="date"
              value={form.holidayDate}
            />
          </div>
          <div className="field">
            <label htmlFor="holiday-name">Tên ngày lễ</label>
            <input
              className="input"
              id="holiday-name"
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
    </ProtectedAuthShell>
  );
}
