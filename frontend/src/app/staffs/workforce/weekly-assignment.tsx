'use client';

import { useMutation } from '@tanstack/react-query';
import { CalendarDays, Pencil, Plus, Search } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { addDays, displayDay, staffDate, weekStart } from '@/app/staff/staff-workspace';
import { notify } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { RequiredMark } from '@/components/ui/required-mark';
import { SearchFilter } from '@/components/ui/search-filter';
import { useAuthStore } from '@/features/auth/auth.store';
import { postResourceAction, updateResourceAction } from '@/features/workspace/retail.api';
import {
  sameDayWorkWindowError,
  shiftTemplateLabel,
  useAssignmentRoster,
  useRefreshWorkforce,
  useShiftTemplates,
  useWorkLocations,
  workforce,
  type LocationSelection,
  type ScheduleAssignment,
} from '@/features/workspace/workforce-api';

export const assignmentWeekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const keepOriginalHours = 'original-hours';

export function useCanAssignShifts() {
  return useAuthStore((state) => {
    const user = state.session?.user;

    return Boolean(user?.managedLocation || user?.permissions.includes('employee-schedules.write'));
  });
}

export function WeeklyAssignmentButton({
  location,
  initialWeek,
  onAssigned,
  label = 'Phân ca mới',
}: {
  location?: LocationSelection;
  initialWeek?: string;
  onAssigned?: (day: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const allowed = useCanAssignShifts();

  if (!allowed) {
    return null;
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="btn btn-primary"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Plus aria-hidden="true" className="size-4" /> {label}
      </button>
      {open ? (
        <ScheduleAssignmentForm
          initialDate={initialWeek}
          location={location}
          onAssigned={onAssigned}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function ScheduleAssignmentForm({
  initialDate,
  location,
  schedule,
  onAssigned,
  onClose,
}: {
  initialDate?: string;
  location?: LocationSelection;
  schedule?: ScheduleAssignment;
  onAssigned?: (day: string) => void;
  onClose: () => void;
}) {
  const formId = useId();
  const today = staffDate();
  const defaultDate = schedule?.workDate ?? initialDate ?? today;
  const nextWeek = addDays(weekStart(today), 7);
  const [date, setDate] = useState(defaultDate);
  const [assignNextWeek, setAssignNextWeek] = useState(false);
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5]);
  const [locationId, setLocationId] = useState(location?.locationId ?? '');
  const [employeeIds, setEmployeeIds] = useState(schedule ? [schedule.userId] : []);
  const [search, setSearch] = useState('');
  const [templateId, setTemplateId] = useState(schedule ? keepOriginalHours : '');
  const isChainManager = useAuthStore((state) => {
    const user = state.session?.user;

    return Boolean(
      user &&
      !user.managedLocation &&
      !user.workLocation &&
      user.permissions.includes('employee-schedules.read'),
    );
  });

  const places = useWorkLocations();
  const selectedPlace = places.data?.locations.find(({ id }) => id === locationId);
  const selection =
    location ??
    (selectedPlace && {
      locationId: selectedPlace.id,
      kind: selectedPlace.kind,
    });
  const roster = useAssignmentRoster(selection);
  const templates = useShiftTemplates(selection, true);
  const chainTemplates = useShiftTemplates(
    { kind: 'company' },
    isChainManager && Boolean(selection),
  );
  const refresh = useRefreshWorkforce();

  const employees = roster.data ?? [];
  const term = search.trim().toLocaleLowerCase('vi');
  const visibleEmployees = employees.filter(({ fullName, username, phone }) =>
    [fullName, username, phone].some((value) => value?.toLocaleLowerCase('vi').includes(term)),
  );

  if (
    schedule &&
    !employees.some(({ id }) => id === schedule.userId) &&
    schedule.employee.toLocaleLowerCase('vi').includes(term)
  ) {
    visibleEmployees.unshift({ id: schedule.userId, fullName: schedule.employee });
  }

  const visibleIds = visibleEmployees.map(({ id }) => id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => employeeIds.includes(id));

  const templateOptions = [
    ...(templates.data ?? []).map((item) => ({ item, group: 'Địa điểm' })),
    ...(chainTemplates.data ?? []).map((item) => ({ item, group: 'Toàn bộ chuỗi' })),
  ]
    .filter(({ item }) => !sameDayWorkWindowError(item.startTime, item.endTime))
    .map(({ item, group }) => ({ value: item.id, label: shiftTemplateLabel(item), group }));

  if (schedule) {
    templateOptions.unshift({
      value: keepOriginalHours,
      label: schedule.shiftName + ' · ' + schedule.hours,
      group: 'Ca hiện tại',
    });
  }

  const assignmentDays = assignNextWeek
    ? days.map((weekday) => addDays(nextWeek, weekday)).sort()
    : date
      ? [date]
      : [];

  const count = assignmentDays.length * employeeIds.length;
  const valid = Boolean(
    selection &&
    roster.isSuccess &&
    employeeIds.length &&
    count &&
    templateOptions.some(({ value }) => value === templateId),
  );

  const assignment = useMutation({
    mutationFn: async () => {
      if (schedule) {
        await updateResourceAction('/' + workforce + '/assignments/' + schedule.id, {
          userId: employeeIds[0],
          workDate: date,
          ...(templateId !== keepOriginalHours && { templateId }),
        });

        return null;
      }

      return postResourceAction<{ assigned: number; skipped: number }>(
        '/' + workforce + '/assignments',
        {
          ...selection,
          userIds: employeeIds,
          templateId,
          ...(assignNextWeek ? { week: nextWeek, weekdays: days } : { from: date }),
        },
      );
    },
    onSuccess: async (result) => {
      if (result) {
        notify(
          `Đã phân ${result.assigned} ca.${result.skipped ? ` Bỏ qua ${result.skipped} ca đã có.` : ''}`,
        );
      } else {
        notify('Đã cập nhật ca làm việc.');
      }

      const first = assignmentDays[0];

      if (first) {
        onAssigned?.(first);
      }

      onClose();
      await refresh();
    },
  });
  const error =
    assignment.error ?? places.error ?? roster.error ?? templates.error ?? chainTemplates.error;
  const busy = assignment.isPending;

  function toggleEmployee(id: string) {
    setEmployeeIds((current) => {
      if (current.includes(id)) {
        return current.filter((value) => value !== id);
      }

      return schedule ? [id] : [...current, id];
    });
  }

  function selectVisible() {
    setEmployeeIds((current) =>
      allVisibleSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])],
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (valid && !busy) {
      assignment.mutate();
    }
  }

  return createPortal(
    <Modal
      className="sm:max-w-2xl!"
      closeDisabled={busy}
      footer={
        <>
          <button className="btn" disabled={busy} onClick={onClose} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" disabled={!valid || busy} form={formId} type="submit">
            {schedule ? (
              <Pencil aria-hidden="true" className="size-4" />
            ) : (
              <Plus aria-hidden="true" className="size-4" />
            )}
            {busy ? 'Đang lưu…' : schedule ? 'Lưu thay đổi' : 'Phân ca'}
          </button>
        </>
      }
      onClose={onClose}
      open
      scrollBody
      title={schedule ? 'Sửa ca làm việc' : 'Phân ca làm việc'}
    >
      <form className="min-w-0 space-y-4" id={formId} onSubmit={submit}>
        <fieldset className="min-w-0 space-y-2" disabled={busy}>
          <legend className="text-sm font-semibold">
            Nhân viên <RequiredMark />
          </legend>
          <SearchFilter
            ariaLabel="Địa điểm làm việc"
            disabled={Boolean(location) || busy}
            onChange={(value) => {
              setLocationId(value);
              setEmployeeIds([]);
              setSearch('');
              setTemplateId('');
            }}
            options={(places.data?.locations ?? []).map(({ id, name, kind }) => ({
              value: id,
              label: name,
              group: kind === 'branches' ? 'Chi nhánh' : 'Kho',
            }))}
            className="w-full"
            required
            triggerLabel={
              !locationId
                ? 'Chọn chi nhánh hoặc kho'
                : (selectedPlace?.name ?? 'Đang tải địa điểm…')
            }
            triggerClassName="input w-full"
            value={locationId}
          />
          {selection ? (
            <>
              <label className="relative block">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                />
                <input
                  aria-label="Tìm nhân viên"
                  autoComplete="off"
                  className="input w-full pl-9"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm tên hoặc SĐT"
                  value={search}
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {visibleEmployees.length} nhân viên
                  {employeeIds.length ? ` · đã chọn ${employeeIds.length}` : ''}
                </span>
                <div className="flex items-center gap-3 text-foreground">
                  {!schedule && visibleIds.length ? (
                    <button
                      className="py-1 font-semibold hover:text-primary"
                      onClick={selectVisible}
                      type="button"
                    >
                      {allVisibleSelected ? 'Bỏ chọn' : 'Chọn tất cả'}
                    </button>
                  ) : null}
                  {employeeIds.length ? (
                    <button
                      className="py-1 font-semibold hover:text-primary"
                      onClick={() => setEmployeeIds([])}
                      type="button"
                    >
                      Xóa chọn
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="rounded-xl border border-border p-2">
                <div
                  aria-label="Danh sách nhân viên"
                  className="grid max-h-48 content-start gap-1 overflow-y-auto overscroll-contain px-1 [scrollbar-gutter:stable_both-edges]"
                  role="group"
                >
                  {visibleEmployees.length ? (
                    visibleEmployees.map(({ id, fullName, username }) => (
                      <label
                        className={`flex min-h-10 min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-item-hover ${employeeIds.includes(id) ? 'bg-primary/10' : ''}`}
                        key={id}
                      >
                        <input
                          checked={employeeIds.includes(id)}
                          className="size-4 shrink-0 accent-primary"
                          onChange={() => toggleEmployee(id)}
                          type="checkbox"
                        />
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {fullName}
                          {username ? ` (${username})` : ''}
                        </span>
                      </label>
                    ))
                  ) : (
                    <p className="px-2 py-4 text-center text-sm text-muted">
                      {roster.isPending ? 'Đang tải nhân viên…' : 'Không có nhân viên phù hợp.'}
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">
              Chọn chi nhánh hoặc kho để xem nhân viên.
            </div>
          )}
        </fieldset>

        <div className="space-y-2">
          <p className="text-sm font-semibold">
            Ca làm <RequiredMark />
          </p>
          <SearchFilter
            ariaLabel="Ca làm"
            disabled={busy || !selection || templates.isPending}
            onChange={setTemplateId}
            options={templateOptions}
            className="w-full"
            required
            triggerLabel={templateId ? undefined : 'Chọn ca làm'}
            triggerClassName="input w-full"
            value={templateId}
          />
          {selection &&
          templates.isSuccess &&
          !templateOptions.length &&
          !chainTemplates.isFetching ? (
            <p className="text-xs text-muted">Chưa có ca mẫu phù hợp tại địa điểm này.</p>
          ) : null}
        </div>

        {!schedule ? (
          <button
            aria-checked={assignNextWeek}
            aria-label="Phân ca tuần tới"
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3 py-3 text-left hover:bg-item-hover disabled:opacity-60"
            disabled={busy}
            onClick={() => setAssignNextWeek(!assignNextWeek)}
            role="switch"
            type="button"
          >
            <span>
              <span className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays aria-hidden="true" className="size-4 shrink-0" /> Phân ca tuần tới
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                Chọn các ngày làm việc từ thứ Hai đến Chủ nhật.
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ${assignNextWeek ? 'justify-end bg-primary' : 'bg-surface-hover'}`}
            >
              <span className="size-4 rounded-full bg-white shadow-sm" />
            </span>
          </button>
        ) : null}

        <div className={assignNextWeek ? 'space-y-3 rounded-xl border border-border p-4' : ''}>
          {assignNextWeek ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold">Tuần tới</p>
              <p className="text-sm tabular-nums text-muted">
                {displayDay(nextWeek)} – {displayDay(addDays(nextWeek, 6))}
              </p>
            </div>
          ) : (
            <label className="block w-full space-y-2 text-sm font-semibold sm:max-w-60">
              <span>
                Ngày làm <RequiredMark />
              </span>
              <input
                className="input w-full min-w-0"
                disabled={busy}
                onChange={(event) => setDate(event.target.value)}
                required
                type="date"
                value={date}
              />
            </label>
          )}
          {assignNextWeek ? (
            <fieldset className="space-y-2" disabled={busy}>
              <legend className="text-sm font-semibold">
                Làm vào các thứ <RequiredMark />
              </legend>
              <div className="inline-flex max-w-full flex-wrap overflow-hidden rounded-xl border border-border">
                {assignmentWeekdays.map((day, index) => (
                  <button
                    aria-pressed={days.includes(index)}
                    className={`min-w-8 border-r border-border px-2 py-2 text-xs font-semibold last:border-r-0 ${days.includes(index) ? 'bg-primary text-primary-foreground' : 'hover:bg-item-hover'}`}
                    key={day}
                    onClick={() =>
                      setDays((current) =>
                        current.includes(index)
                          ? current.filter((value) => value !== index)
                          : [...current, index],
                      )
                    }
                    type="button"
                  >
                    {day}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">
                Dự kiến {count.toLocaleString('vi-VN')} ca. Các ca đã có đúng khung giờ sẽ được bỏ
                qua.
              </p>
            </fieldset>
          ) : null}
        </div>

        {error ? (
          <p className="error-block" role="alert">
            {error.message}
          </p>
        ) : null}
      </form>
    </Modal>,
    document.body,
  );
}
