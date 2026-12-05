'use client';

import { useMutation } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { staffDate, weekStart } from '@/app/staff/staff-workspace';
import { notify } from '@/components/ui/action-feedback';
import { Modal } from '@/components/ui/modal';
import { RequiredMark } from '@/components/ui/required-mark';
import { SearchFilter } from '@/components/ui/search-filter';
import { SearchList } from '@/components/ui/search-list';
import { useAuthStore } from '@/features/auth/auth.store';
import { postResourceAction } from '@/features/workspace/retail.api';
import {
  sameDayWorkWindowError,
  shiftTemplateLabel,
  useRefreshWorkforce,
  useShiftTemplates,
  useWorkLocations,
  useWorkWeek,
  workforce,
  type LocationSelection,
} from '@/features/workspace/workforce-api';
import { WeekControls } from './week-controls';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function WeeklyAssignmentButton({
  location,
  initialWeek,
}: {
  location?: LocationSelection;
  initialWeek?: string;
}) {
  const [open, setOpen] = useState(false);
  const allowed = useAuthStore((state) => {
    const user = state.session?.user;

    return Boolean(user?.managedLocation || user?.permissions.includes('employee-schedules.write'));
  });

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
        <Plus aria-hidden="true" className="size-4" /> Phân ca tuần
      </button>
      {open
        ? createPortal(
            <WeeklyAssignmentForm
              initialWeek={initialWeek ?? weekStart(staffDate())}
              location={location}
              onClose={() => setOpen(false)}
            />,
            document.body,
          )
        : null}
    </>
  );
}

function WeeklyAssignmentForm({
  initialWeek,
  location,
  onClose,
}: {
  initialWeek: string;
  location?: LocationSelection;
  onClose: () => void;
}) {
  const [week, setWeek] = useState(initialWeek);
  const [locationId, setLocationId] = useState('');
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const employeeInputId = useId();
  const places = useWorkLocations(!location);
  const selectedPlace = places.data?.locations.find(({ id }) => id === locationId);
  const selection =
    location ?? (selectedPlace && { locationId: selectedPlace.id, kind: selectedPlace.kind });
  const weekData = useWorkWeek(selection, week, true);
  const templates = useShiftTemplates(selection, true);
  const chainTemplates = useShiftTemplates({ kind: 'company' }, !location && Boolean(selection));
  const refresh = useRefreshWorkforce();
  const employees = weekData.data?.employees ?? [];
  const selectedEmployees = employees.filter(({ id }) => employeeIds.includes(id));
  const searchTerm = search.trim().toLocaleLowerCase('vi');
  const options = [
    ...(templates.data ?? []).map((item) => ({ item, company: false })),
    ...(chainTemplates.data ?? []).map((item) => ({ item, company: true })),
  ]
    .filter(({ item }) => !sameDayWorkWindowError(item.startTime, item.endTime))
    .map(({ item, company }) => ({
      value: item.id,
      label: shiftTemplateLabel(item),
      group: company ? 'Toàn bộ chuỗi' : 'Địa điểm đang phân ca',
    }));
  const template = options.find(({ value }) => value === templateId);
  const assignment = useMutation({
    mutationFn: (
      body: LocationSelection & {
        week: string;
        userIds: string[];
        templateId: string;
        weekdays: number[];
      },
    ) =>
      postResourceAction<{ assigned: number; skipped: number }>(
        '/' + workforce + '/assignments',
        body,
      ),
    onSuccess: async ({ assigned, skipped }) => {
      notify(`Đã phân ${assigned} ca.${skipped ? ` Bỏ qua ${skipped} ca đã có.` : ''}`);
      await refresh();
      onClose();
    },
  });
  const busy = assignment.isPending;
  const valid = Boolean(
    selection &&
    template &&
    days.length &&
    employeeIds.length &&
    selectedEmployees.length === employeeIds.length &&
    weekData.isSuccess &&
    templates.isSuccess,
  );
  const error =
    assignment.error ?? places.error ?? weekData.error ?? templates.error ?? chainTemplates.error;

  function toggleEmployee(id: string) {
    setEmployeeIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
    setSearch('');
  }

  return (
    <Modal closeDisabled={busy} onClose={onClose} open title="Phân ca làm việc">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();

          if (valid && selection && !busy) {
            assignment.mutate({
              ...selection,
              week,
              userIds: employeeIds,
              templateId,
              weekdays: days,
            });
          }
        }}
      >
        {!location ? (
          <label className="field">
            <span>
              Địa điểm <RequiredMark />
            </span>
            <select
              className="input"
              disabled={busy || places.isPending}
              onChange={(event) => {
                setLocationId(event.target.value);
                setEmployeeIds([]);
                setSearch('');
                setTemplateId('');
                assignment.reset();
              }}
              required
              value={locationId}
            >
              <option value="">
                {places.isPending ? 'Đang tải địa điểm…' : 'Chọn chi nhánh hoặc kho'}
              </option>
              {places.data?.locations.map(({ id, name, kind }) => (
                <option key={id} value={id}>
                  {name} · {kind === 'branches' ? 'Chi nhánh' : 'Kho'}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="field">
          <label htmlFor={employeeInputId}>
            Nhân viên <RequiredMark />
          </label>
          <SearchList
            ariaLabel="Tìm nhân viên"
            disabled={busy || !selection || weekData.isPending}
            inputId={employeeInputId}
            isItemSelected={({ id }) => employeeIds.includes(id)}
            items={employees.filter(({ fullName }) =>
              fullName.toLocaleLowerCase('vi').includes(searchTerm),
            )}
            multiple
            onChange={setSearch}
            onSelect={({ id }) => toggleEmployee(id)}
            overlay
            placeholder="Tìm theo tên nhân viên"
            renderItem={({ fullName }) => fullName}
            value={search}
          />
          {selectedEmployees.length ? (
            <div className="flex flex-wrap gap-2">
              {selectedEmployees.map(({ id, fullName }) => (
                <button
                  aria-label={`Bỏ chọn ${fullName}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-hover px-2.5 py-1 text-xs"
                  disabled={busy}
                  key={id}
                  onClick={() => toggleEmployee(id)}
                  type="button"
                >
                  {fullName} <X aria-hidden="true" className="size-3.5" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="field">
          <span>
            Ca làm <RequiredMark />
          </span>
          <SearchFilter
            ariaLabel="Ca làm"
            disabled={busy || !selection || templates.isPending || !options.length}
            onChange={setTemplateId}
            options={options}
            required
            triggerClassName="input w-full"
            triggerLabel={template ? undefined : 'Chọn ca làm'}
            value={template?.value ?? ''}
          />
          {selection &&
          templates.isSuccess &&
          !options.length &&
          (location || chainTemplates.isSuccess) ? (
            <p className="text-sm text-muted">Chưa có ca mẫu hợp lệ cho địa điểm này.</p>
          ) : null}
        </div>
        <div className="grid gap-3 rounded-xl border border-border p-3.5">
          <WeekControls disabled={busy} onChange={setWeek} week={week} />
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">
              Làm vào các thứ <RequiredMark />
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {weekdays.map((day, index) => (
                <button
                  aria-pressed={days.includes(index)}
                  className={`btn min-w-10 justify-center ${days.includes(index) ? 'btn-primary' : ''}`}
                  disabled={busy}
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
          </fieldset>
          {employeeIds.length && days.length ? (
            <p className="text-xs text-muted">
              Dự kiến {employeeIds.length * days.length} ca. Ca đã có cùng giờ sẽ được bỏ qua.
            </p>
          ) : null}
        </div>
        {error ? (
          <p className="error-block" role="alert">
            {error.message}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn" disabled={busy} onClick={onClose} type="button">
            Hủy
          </button>
          <button className="btn btn-primary" disabled={!valid || busy} type="submit">
            <Plus aria-hidden="true" className="size-4" /> {busy ? 'Đang phân ca…' : 'Phân ca'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
