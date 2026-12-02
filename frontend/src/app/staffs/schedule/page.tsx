'use client';

import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  listResource,
  postResourceAction,
  type RetailRecord,
  updateResource,
} from '@/features/workspace/retail.api';

import { StaffRequestReview } from './staff-request-review';

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const calendarDay = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' });

function dateKey(date: Date) {
  return calendarDay.format(date);
}

function formatMonth(date: Date) {
  return date.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
}

function formatTime(value: unknown) {
  return new Date(String(value)).toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isToday(date: Date) {
  const today = new Date();

  return dateKey(date) === dateKey(today);
}

export default function StaffSchedulePage() {
  const [open, setOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<RetailRecord | null>(null);
  const [month, setMonth] = useState(() => new Date());
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [scheduleType, setScheduleType] = useState<'NORMAL' | 'OVERTIME'>('NORMAL');
  const [templateForm, setTemplateForm] = useState({
    name: '',
    startTime: '08:00',
    endTime: '17:00',
  });
  const [form, setForm] = useState({
    userIds: '',
    workDate: '',
    shiftTemplateId: '',
  });
  const client = useQueryClient();
  const users = useQuery({
    queryKey: ['users', 'schedule'],
    queryFn: () => listResource('users', { limit: 100 }),
  });
  const branches = useQuery({
    queryKey: ['branches', 'schedule'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const templates = useQuery({
    queryKey: ['shift-templates'],
    queryFn: () => listResource('shift-templates', { page: 1, limit: 100 }),
  });
  const fromDate = new Date(month.getFullYear(), month.getMonth(), 1);
  const toDate = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const from = dateKey(fromDate);
  const to = dateKey(toDate);
  const schedules = useQuery({
    queryKey: ['employee-schedules', from, to],
    queryFn: () => listResource('employee-schedules', { from, to, limit: 100 }),
  });
  const holidays = useQuery({
    queryKey: ['holidays', 'schedule', from, to],
    queryFn: () => listResource('holidays', { from, to, isActive: 'true', limit: 100 }),
  });
  const create = useMutation({
    meta: { successMessage: 'Đã thêm lịch làm việc.' },
    mutationFn: () =>
      postResourceAction('/working-schedules/bulk', {
        schedules: [
          {
            userId: form.userIds
              .split(',')
              .map((id) => id.trim())
              .filter(Boolean),
            shiftTemplateId: form.shiftTemplateId,
            workDate: form.workDate,
            scheduleType,
          },
        ],
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ userIds: '', workDate: '', shiftTemplateId: '' });
      setScheduleType('NORMAL');
      await client.invalidateQueries({ queryKey: ['employee-schedules'] });
    },
  });
  const saveTemplate = useMutation({
    meta: { successMessage: 'Đã lưu mẫu ca làm việc.' },
    mutationFn: () =>
      editingTemplate
        ? updateResource('shift-templates', editingTemplate.id, templateForm)
        : createResource('shift-templates', templateForm),
    onSuccess: async () => {
      setTemplateOpen(false);
      setEditingTemplate(null);
      setTemplateForm({ name: '', startTime: '08:00', endTime: '17:00' });
      await client.invalidateQueries({ queryKey: ['shift-templates'] });
    },
  });

  const calendarDays = useMemo(() => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const start = new Date(firstDay);

    start.setDate(firstDay.getDate() - mondayOffset);

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);

      date.setDate(start.getDate() + index);

      return date;
    });
  }, [month]);

  const filteredSchedules = (schedules.data?.data ?? []).filter((schedule) => {
    const user = users.data?.data.find((item) => item.id === schedule.userId);
    const matchesSearch = String(user?.fullName ?? '')
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus = status === 'ALL' || String(schedule.status ?? '') === status;

    return matchesSearch && matchesStatus;
  });

  const changeMonth = (offset: number) => {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  };

  const schedulesByDate = new Map<string, RetailRecord[]>();

  filteredSchedules.forEach((schedule) => {
    const key = String(schedule.workDate ?? '').slice(0, 10);

    schedulesByDate.set(key, [...(schedulesByDate.get(key) ?? []), schedule]);
  });
  const holidayDates = new Map(
    (holidays.data?.data ?? []).map((holiday) => [
      String(holiday.holidayDate ?? '').slice(0, 10),
      String(holiday.name ?? 'Ngày lễ'),
    ]),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Lịch làm">
      <div className="ikiot-inner-page staffs-page staffs-schedule-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          <a className="breadcrumb-home" href="/staffs">
            Nhân viên
          </a>
          <span>›</span>
          Lịch làm
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Lịch làm việc</h1>
            <p className="text-sm text-muted">Quản lý lịch làm việc và phân ca cho nhân viên</p>
          </div>
          <div className="ikiot-heading-actions">
            <StaffRequestReview />
            <button
              className="btn"
              onClick={() => {
                setEditingTemplate(null);
                setTemplateForm({ name: '', startTime: '08:00', endTime: '17:00' });
                setTemplateOpen(true);
              }}
              type="button"
            >
              <Clock3 className="size-4" />
              Ca mẫu
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" />
              Phân ca mới
            </button>
          </div>
        </div>

        <section className="ikiot-report-card staffs-card mt-6 min-h-[640px] p-4 lg:p-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  className="icon-button"
                  onClick={() => changeMonth(-1)}
                  title="Tháng trước"
                  type="button"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  className="btn min-w-[168px] justify-center font-semibold capitalize"
                  type="button"
                >
                  {formatMonth(month)}
                </button>
                <button
                  className="icon-button"
                  onClick={() => changeMonth(1)}
                  title="Tháng sau"
                  type="button"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative min-w-48 max-w-xs">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    className="input h-9 pl-9"
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tìm nhân viên, ca..."
                    value={search}
                  />
                </label>
                <SearchFilter
                  ariaLabel="Lọc theo trạng thái ca làm"
                  onChange={setStatus}
                  options={[
                    { value: 'ALL', label: 'Tất cả trạng thái' },
                    { value: 'SCHEDULED', label: 'Đã phân ca' },
                    { value: 'CANCELLED', label: 'Đã hủy' },
                  ]}
                  triggerClassName="input h-9 w-36"
                  value={status}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="font-medium text-foreground">Chú thích:</span>
              <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-medium">
                Lễ
              </span>
              <span>Ngày lễ</span>
            </div>

            {schedules.isError ? (
              <p className="error-block" role="alert">
                {schedules.error.message}
              </p>
            ) : null}
            <div className="overflow-hidden rounded-lg border">
              <div className="grid grid-cols-7 border-b bg-surface-hover">
                {WEEK_DAYS.map((day) => (
                  <div className="py-2 text-center text-xs font-medium text-muted" key={day}>
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarDays.map((date) => {
                  const key = dateKey(date);
                  const daySchedules = schedulesByDate.get(key) ?? [];
                  const isCurrentMonth = date.getMonth() === month.getMonth();
                  const isSunday = date.getDay() === 0;
                  const holidayName = holidayDates.get(key);

                  return (
                    <div
                      className={`min-h-[110px] border-b border-r p-1.5 ${!isCurrentMonth ? 'bg-surface-hover/70' : ''} ${isSunday ? 'bg-rose-500/5' : ''}`}
                      key={key}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-medium ${isToday(date) ? 'bg-primary text-primary-foreground' : ''} ${!isCurrentMonth ? 'text-muted' : ''}`}
                        >
                          {date.getDate()}
                        </span>
                        {isSunday ? (
                          <span className="rounded bg-rose-500/15 px-1 py-0.5 text-[9px] font-medium text-rose-700 dark:text-rose-300">
                            CN
                          </span>
                        ) : null}
                      </div>
                      {holidayName ? (
                        <div className="mt-1 truncate rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-medium text-amber-800 dark:text-amber-200">
                          {holidayName}
                        </div>
                      ) : null}
                      <div className="mt-1 flex flex-col gap-0.5">
                        {daySchedules.map((schedule) => (
                          <div
                            className="truncate rounded bg-primary/10 px-1 py-0.5 text-[10px] text-primary"
                            key={schedule.id}
                            title={String(schedule.userId)}
                          >
                            {formatTime(schedule.startsAt)} ·{' '}
                            {String(
                              users.data?.data.find((user) => user.id === schedule.userId)
                                ?.fullName ?? 'Nhân viên',
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {!filteredSchedules.length && !schedules.isLoading ? (
              <p className="py-4 text-center text-sm text-muted">
                Không có lịch làm việc trong tháng này.
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <Modal
        className="sm:max-w-lg"
        onClose={() => {
          if (!saveTemplate.isPending) {
            setTemplateOpen(false);
          }
        }}
        open={templateOpen}
        title="Quản lý ca mẫu"
      >
        <div className="space-y-4">
          <div className="form-grid">
            <div className="field col-span-full">
              <label htmlFor="template-name">Tên ca</label>
              <input
                className="input"
                id="template-name"
                onChange={(event) => setTemplateForm({ ...templateForm, name: event.target.value })}
                placeholder="Ca hành chính"
                value={templateForm.name}
              />
            </div>
            <div className="field">
              <label htmlFor="template-start">Giờ bắt đầu</label>
              <input
                className="input"
                id="template-start"
                onChange={(event) =>
                  setTemplateForm({ ...templateForm, startTime: event.target.value })
                }
                type="time"
                value={templateForm.startTime}
              />
            </div>
            <div className="field">
              <label htmlFor="template-end">Giờ kết thúc</label>
              <input
                className="input"
                id="template-end"
                onChange={(event) =>
                  setTemplateForm({ ...templateForm, endTime: event.target.value })
                }
                type="time"
                value={templateForm.endTime}
              />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">
              Ca mẫu hiện có ({templates.data?.data.length ?? 0})
            </h3>
            <div className="space-y-2">
              {templates.data?.data.length ? (
                templates.data.data.map((template) => (
                  <button
                    className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm hover:bg-item-hover"
                    key={template.id}
                    onClick={() => {
                      setEditingTemplate(template);
                      setTemplateForm({
                        name: String(template.name ?? ''),
                        startTime: String(template.startTime ?? '08:00'),
                        endTime: String(template.endTime ?? '17:00'),
                      });
                    }}
                    type="button"
                  >
                    <span>{String(template.name ?? 'Ca mẫu')}</span>
                    <span className="text-xs text-muted">
                      {String(template.startTime ?? '')} - {String(template.endTime ?? '')}
                    </span>
                  </button>
                ))
              ) : (
                <div className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted">
                  Chưa có ca mẫu nào.
                </div>
              )}
            </div>
          </div>
          <div className="modal-footer">
            {editingTemplate ? (
              <button
                className="btn"
                onClick={() => {
                  setEditingTemplate(null);
                  setTemplateForm({ name: '', startTime: '08:00', endTime: '17:00' });
                }}
                type="button"
              >
                Hủy sửa
              </button>
            ) : null}
            <button
              className="btn btn-primary"
              disabled={!templateForm.name.trim() || saveTemplate.isPending}
              onClick={() => saveTemplate.mutate()}
              type="button"
            >
              {editingTemplate ? 'Lưu thay đổi' : 'Thêm ca mẫu'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        className="sm:max-w-lg"
        onClose={() => setOpen(false)}
        open={open}
        title="Phân ca làm việc"
      >
        <div className="space-y-4">
          <div className="field">
            <label htmlFor="schedule-staff">Nhân viên</label>
            <input
              className="input"
              id="schedule-staff"
              onChange={(event) => setForm({ ...form, userIds: event.target.value })}
              placeholder="Nhập ID nhân viên (phân cách bằng dấu phẩy)"
              value={form.userIds}
            />
          </div>
          <div className="field">
            <label htmlFor="schedule-date">Ngày làm</label>
            <input
              className="input"
              id="schedule-date"
              onChange={(event) => setForm({ ...form, workDate: event.target.value })}
              type="date"
              value={form.workDate}
            />
          </div>
          <div className="field">
            <label htmlFor="schedule-template">Ca làm</label>
            <select
              className="input"
              id="schedule-template"
              onChange={(event) => setForm({ ...form, shiftTemplateId: event.target.value })}
              value={form.shiftTemplateId}
            >
              <option value="">Chọn ca làm</option>
              {templates.data?.data.map((template) => (
                <option key={template.id} value={template.id}>
                  {String(template.name ?? 'Ca mẫu')} ({String(template.startTime)} -{' '}
                  {String(template.endTime)})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="schedule-type">Loại ca</label>
            <select
              className="input"
              id="schedule-type"
              onChange={(event) => setScheduleType(event.target.value as 'NORMAL' | 'OVERTIME')}
              value={scheduleType}
            >
              <option value="NORMAL">Ca thường</option>
              <option value="OVERTIME">Tăng ca</option>
            </select>
          </div>
        </div>
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !form.userIds.trim() || !form.workDate || !form.shiftTemplateId || create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            {create.isPending ? 'Đang lưu...' : 'Lưu phân ca'}
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
