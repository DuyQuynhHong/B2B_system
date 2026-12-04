'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { SearchFilter } from '@/components/ui/search-filter';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { CalendarCheck, Plus, Save, Trash2 } from 'lucide-react';
import { displayDay, staffTime } from '@/app/staff/staff-workspace';
import { fieldClass } from '@/app/staff/staff-ui';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { postResourceAction, replaceResource } from '@/features/workspace/retail.api';
import {
  displayMinutes,
  sameDayWorkWindowError,
  shiftTemplateLabel,
  useRefreshWorkforce,
  useShiftTemplates,
  workforce,
  workWindowOrderError,
  type Assignment,
  type Coverage,
  type LocationSelection,
  type Week,
  type WorkWindow,
} from '@/features/workspace/workforce-api';

type Props = { data: Week; week: string; location: LocationSelection; managed: boolean };

function Panel({
  id,
  title,
  action,
  children,
}: {
  id?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5" id={id}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function WindowFields({
  value,
  onChange,
  weekEnd,
  week,
}: {
  value: WorkWindow;
  onChange: (value: WorkWindow) => void;
  weekEnd: string;
  week: string;
}) {
  const timeError =
    value.startTime && value.endTime ? workWindowOrderError(value.startTime, value.endTime) : null;

  return (
    <>
      <label className="field min-w-0">
        <span>
          Ngày
          <RequiredMark />
        </span>
        <input
          className={fieldClass}
          min={week}
          max={weekEnd}
          type="date"
          value={value.workDate}
          onChange={(event) => onChange({ ...value, workDate: event.target.value })}
        />
      </label>
      <label className="field min-w-0">
        <span>
          Từ giờ
          <RequiredMark />
        </span>
        <input
          className={fieldClass}
          type="time"
          value={value.startTime}
          onChange={(event) => onChange({ ...value, startTime: event.target.value })}
        />
      </label>
      <label className="field min-w-0">
        <span>
          Đến giờ
          <RequiredMark />
        </span>
        <input
          aria-invalid={Boolean(timeError)}
          className={fieldClass}
          type="time"
          value={value.endTime}
          onChange={(event) => onChange({ ...value, endTime: event.target.value })}
        />
        {timeError ? (
          <span className="text-xs text-error-text" role="alert">
            {timeError}
          </span>
        ) : null}
      </label>
    </>
  );
}

export function WeeklyPlan({ data, week, location, managed }: Props) {
  const { plan, employees } = data;
  const [assignments, setAssignments] = useState(plan?.assignments ?? []);
  const [coverage, setCoverage] = useState(plan?.coverage ?? []);
  const [hours, setHours] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (plan?.targets ?? []).map(({ userId, minutes }) => [
        userId,
        String(Math.round((minutes / 60) * 100) / 100),
      ]),
    ),
  );
  const [commonHours, setCommonHours] = useState('');
  const [changed, setChanged] = useState(false);
  const [templateId, setTemplateId] = useState('');
  const confirm = useActionConfirmation();
  const refresh = useRefreshWorkforce();
  const weekEndDate = new Date(week);

  weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);
  const weekEnd = weekEndDate.toISOString().slice(0, 10);
  const version = plan?.version ?? 0;
  const canEdit = managed && !plan?.publishedAt;
  const templates = useShiftTemplates(location, canEdit);
  const availableTemplates =
    templates.data?.filter(
      ({ startTime, endTime }) => !sameDayWorkWindowError(startTime, endTime),
    ) ?? [];
  const selectedTemplate = availableTemplates.find(({ id }) => id === templateId);
  const pendingAvailability = data.requests.filter(
    ({ kind, status }) => kind === 'AVAILABILITY' && status === 'PENDING',
  );
  const initialWindow = { workDate: week, startTime: '08:00', endTime: '17:00' };
  const save = useMutation({
    mutationFn: () =>
      replaceResource('/' + workforce + '/plan', {
        ...location,
        week,
        version,
        assignments,
        coverage,
        targets: employees
          .filter(({ id }) => (hours[id] ?? '').trim() !== '')
          .map(({ id }) => ({ userId: id, minutes: Math.round(Number(hours[id]) * 60) })),
      }),
    onSuccess: async () => {
      notify('Đã lưu lịch nháp.');
      await refresh();
    },
  });

  function updateAssignments(next: Assignment[]) {
    setAssignments(next);
    setChanged(true);
  }

  function updateCoverage(next: Coverage[]) {
    setCoverage(next);
    setChanged(true);
  }

  function addAssignment() {
    const window = selectedTemplate
      ? {
          ...initialWindow,
          startTime: selectedTemplate.startTime,
          endTime: selectedTemplate.endTime,
        }
      : initialWindow;

    updateAssignments([...assignments, { ...window, userId: '' }]);
  }

  const validWindow = ({ workDate, startTime, endTime }: WorkWindow) =>
    workDate >= week &&
    workDate <= weekEnd &&
    startTime &&
    endTime &&
    !workWindowOrderError(startTime, endTime);
  const valid =
    assignments.every((row) => row.userId && validWindow(row)) &&
    coverage.every((row) => row.minimum > 0 && validWindow(row)) &&
    Object.values(hours).every((value) => !value || (Number(value) >= 0 && Number(value) <= 168));

  return (
    <div className="grid gap-4">
      <Panel
        title={plan?.publishedAt ? 'Lịch đã công bố' : 'Lịch nháp'}
        action={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <button
                className="btn"
                disabled={!valid || !changed || save.isPending}
                onClick={() => save.mutate()}
                type="button"
              >
                <Save className="size-4" aria-hidden="true" /> Lưu nháp
              </button>
              <button
                className="btn btn-primary"
                disabled={!valid || !plan || changed || save.isPending}
                onClick={() =>
                  confirm({
                    title: 'Công bố lịch tuần',
                    description:
                      'Lịch được gửi vào mục Lịch của tôi. Hệ thống sẽ kiểm tra định mức giờ, người thiếu và ca trùng trước khi công bố.',
                    confirmLabel: 'Công bố lịch',
                    onConfirm: async () => {
                      await postResourceAction('/' + workforce + '/plan/publish', {
                        ...location,
                        week,
                        version,
                      });
                      notify('Đã công bố lịch tuần.');
                      await refresh();
                    },
                  })
                }
                type="button"
              >
                <CalendarCheck className="size-4" aria-hidden="true" /> Công bố
              </button>
            </div>
          ) : null
        }
      >
        {save.error ? (
          <p className="error-block mb-3" role="alert">
            {save.error.message}
          </p>
        ) : null}
        {data.coverageGaps.length ? (
          <ul className="mb-4 grid gap-2 rounded-xl bg-orange-100 p-3 text-sm text-orange-900 dark:bg-orange-950 dark:text-orange-200">
            {data.coverageGaps.map((gap, index) => (
              <li key={index}>
                Cần bổ sung người · {displayDay(gap.workDate)} · {gap.startTime}–{gap.endTime} · tối
                thiểu {gap.minimum} người
              </li>
            ))}
          </ul>
        ) : null}
        {data.shifts.length ? (
          <ul className="divide-y divide-border">
            {data.shifts.map((shift) => (
              <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={shift.id}>
                <strong className="wrap-anywhere">{shift.users.fullName}</strong>
                <span className="text-muted">
                  {displayDay(shift.workDate.slice(0, 10))} · {staffTime(shift.startsAt)}–
                  {staffTime(shift.endsAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Chưa có ca chính thức trong tuần này.</p>
        )}
      </Panel>
      <Panel title="Khung giờ nhân viên đã đăng ký">
        {pendingAvailability.length ? (
          <ul className="divide-y divide-border">
            {pendingAvailability.map((request) => (
              <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={request.id}>
                <strong className="wrap-anywhere">{request.user?.fullName}</strong>
                <span className="text-muted">
                  {displayDay(request.workDate.slice(0, 10))} · {staffTime(request.startsAt)}–
                  {staffTime(request.endsAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Chưa có khung giờ đăng ký.</p>
        )}
      </Panel>
      {canEdit ? (
        <>
          <Panel
            title="Số giờ làm tối thiểu mỗi tuần"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Số giờ chung"
                  className="input w-28"
                  min={0}
                  max={168}
                  step="any"
                  placeholder="Giờ chung"
                  type="number"
                  value={commonHours}
                  onChange={(event) => setCommonHours(event.target.value)}
                />
                <button
                  className="btn"
                  disabled={!commonHours || Number(commonHours) < 0 || Number(commonHours) > 168}
                  onClick={() => {
                    setHours(Object.fromEntries(employees.map(({ id }) => [id, commonHours])));
                    setChanged(true);
                  }}
                  type="button"
                >
                  Áp dụng cho tất cả
                </button>
              </div>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {employees.map(({ id, fullName }) => (
                <label className="field min-w-0" key={id}>
                  <span className="wrap-anywhere">{fullName}</span>
                  <input
                    className={fieldClass}
                    min={0}
                    max={168}
                    step="any"
                    placeholder="Số giờ"
                    type="number"
                    value={hours[id] ?? ''}
                    onChange={(event) => {
                      setHours({ ...hours, [id]: event.target.value });
                      setChanged(true);
                    }}
                  />
                </label>
              ))}
            </div>
            {!employees.length ? (
              <p className="text-sm text-muted">Chưa có nhân viên ở địa điểm này.</p>
            ) : null}
          </Panel>
          <Panel
            title="Số người tối thiểu theo giờ"
            action={
              <button
                className="btn"
                onClick={() => updateCoverage([...coverage, { ...initialWindow, minimum: 1 }])}
                type="button"
              >
                <Plus className="size-4" aria-hidden="true" /> Thêm khung giờ
              </button>
            }
          >
            <div className="grid gap-3">
              {coverage.map((row, index) => (
                <div
                  className="grid grid-cols-2 items-end gap-2 rounded-xl border border-border p-3 lg:grid-cols-[minmax(9rem,1fr)_repeat(3,minmax(5rem,1fr))_auto]"
                  key={index}
                >
                  <WindowFields
                    value={row}
                    week={week}
                    weekEnd={weekEnd}
                    onChange={(value) =>
                      updateCoverage(
                        coverage.map((item, at) => (at === index ? { ...item, ...value } : item)),
                      )
                    }
                  />
                  <label className="field min-w-0">
                    <span>
                      Tối thiểu
                      <RequiredMark />
                    </span>
                    <input
                      className={fieldClass}
                      min={1}
                      max={300}
                      type="number"
                      value={row.minimum || ''}
                      onChange={(event) =>
                        updateCoverage(
                          coverage.map((item, at) =>
                            at === index ? { ...item, minimum: Number(event.target.value) } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <button
                    aria-label="Bỏ khung giờ"
                    className="icon-button text-red-600 dark:text-red-400"
                    onClick={() => updateCoverage(coverage.filter((_, at) => at !== index))}
                    type="button"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            {!coverage.length ? (
              <p className="text-sm text-muted">Chưa có khung giờ yêu cầu.</p>
            ) : null}
          </Panel>
          <Panel
            id="planned-shifts"
            title="Ca dự kiến"
            action={
              <div className="flex flex-wrap items-center gap-2">
                {availableTemplates.length ? (
                  <SearchFilter
                    ariaLabel="Ca mẫu áp dụng cho ca mới"
                    onChange={setTemplateId}
                    options={[
                      { value: '', label: 'Nhập giờ thủ công' },
                      ...availableTemplates.map((template) => ({
                        value: template.id,
                        label: shiftTemplateLabel(template),
                      })),
                    ]}
                    value={selectedTemplate?.id ?? ''}
                  />
                ) : null}
                <button
                  className="btn"
                  disabled={!employees.length}
                  onClick={addAssignment}
                  type="button"
                >
                  <Plus className="size-4" aria-hidden="true" /> Thêm ca
                </button>
              </div>
            }
          >
            {templates.isError ? (
              <p className="error-block mb-3" role="alert">
                {templates.error.message}
              </p>
            ) : null}
            <div className="grid gap-3">
              {assignments.map((row, index) => (
                <div
                  className="grid grid-cols-2 items-end gap-2 rounded-xl border border-border p-3 lg:grid-cols-[minmax(9rem,1.4fr)_minmax(9rem,1fr)_repeat(2,minmax(5rem,1fr))_auto]"
                  key={index}
                >
                  <label className="field min-w-0">
                    <span>
                      Nhân viên
                      <RequiredMark />
                    </span>
                    <select
                      className={fieldClass}
                      value={row.userId}
                      onChange={(event) =>
                        updateAssignments(
                          assignments.map((item, at) =>
                            at === index ? { ...item, userId: event.target.value } : item,
                          ),
                        )
                      }
                    >
                      <option value="">Chọn nhân viên</option>
                      {employees.map(({ id, fullName }) => (
                        <option key={id} value={id}>
                          {fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <WindowFields
                    value={row}
                    week={week}
                    weekEnd={weekEnd}
                    onChange={(value) =>
                      updateAssignments(
                        assignments.map((item, at) =>
                          at === index ? { ...item, ...value } : item,
                        ),
                      )
                    }
                  />
                  <button
                    aria-label="Bỏ ca dự kiến"
                    className="icon-button text-red-600 dark:text-red-400"
                    onClick={() => updateAssignments(assignments.filter((_, at) => at !== index))}
                    type="button"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            {!assignments.length ? <p className="text-sm text-muted">Chưa có ca dự kiến.</p> : null}
          </Panel>
        </>
      ) : plan ? (
        <Panel title="Định mức và nhu cầu trong tuần">
          <div className="grid gap-5 sm:grid-cols-2">
            <ul className="grid gap-1.5 text-sm">
              {plan.targets.map((target) => (
                <li key={target.userId}>
                  {employees.find(({ id }) => id === target.userId)?.fullName ??
                    'Nhân viên đã chuyển'}{' '}
                  · {displayMinutes(target.minutes)}
                </li>
              ))}
            </ul>
            <ul className="grid gap-1.5 text-sm">
              {plan.coverage.map((row, index) => (
                <li key={index}>
                  {displayDay(row.workDate)} · {row.startTime}–{row.endTime} · tối thiểu{' '}
                  {row.minimum} người
                </li>
              ))}
            </ul>
          </div>
          {!plan.publishedAt && assignments.length ? (
            <ul className="mt-4 space-y-1 text-sm text-muted">
              {assignments.map((row, index) => (
                <li key={index}>
                  {employees.find(({ id }) => id === row.userId)?.fullName ?? 'Nhân viên đã chuyển'}{' '}
                  · {displayDay(row.workDate)} · {row.startTime}–{row.endTime}
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
