'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation } from '@tanstack/react-query';
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { notify } from '@/components/ui/action-feedback';
import { deleteResource, postResourceAction } from '@/features/workspace/retail.api';
import {
  sameDayWorkWindowError,
  useOwnWorkWeek,
  useRefreshWorkforce,
  workforce,
  workWindowLabel,
  type WorkWindow,
} from '@/features/workspace/workforce-api';

import { StaffCard, fieldClass, secondaryAction } from '../../staff-ui';
import { addDays, displayDay, staffDate, weekStart } from '../../staff-workspace';

const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const clockPattern = '(0[1-9]|1[0-2]):[0-5][0-9]';
const completeTime = new RegExp(`^${clockPattern}$`);

type Clock = { time: string; period: 'AM' | 'PM' };
type DayHours = { start: Clock; end: Clock };

const emptyDay: DayHours = {
  start: { time: '', period: 'AM' },
  end: { time: '', period: 'PM' },
};

function formatClockInput(input: string) {
  const clean = input.replace(/[^0-9:]/g, '');
  const [hour, minute] = clean.split(':');

  if (minute !== undefined && hour.length > 0 && hour.length <= 2) {
    const minutes = minute.slice(0, 2);

    return (minutes.length === 2 ? hour.padStart(2, '0') : hour) + ':' + minutes;
  }

  const digits = clean.replaceAll(':', '').slice(0, 4);

  if (digits.length <= 2) {
    return digits;
  }

  if (digits.length === 3 && Number(digits.slice(0, 2)) > 12) {
    return '0' + digits[0] + ':' + digits.slice(1);
  }

  return digits.slice(0, 2) + ':' + digits.slice(2);
}

function time24({ time, period }: Clock) {
  const [hours, minutes] = time.split(':');
  const hour = (Number(hours) % 12) + (period === 'PM' ? 12 : 0);

  return String(hour).padStart(2, '0') + ':' + minutes;
}

function windowError(row: DayHours, submitted: boolean) {
  if (!completeTime.test(row.start.time) || !completeTime.test(row.end.time)) {
    return submitted ? 'Nhập đủ hai giờ theo dạng hh:mm (01:00–12:59).' : null;
  }

  return sameDayWorkWindowError(time24(row.start), time24(row.end));
}

function TimeField({
  disabled,
  errorId,
  label,
  value,
  required,
  onChange,
}: {
  disabled: boolean;
  errorId?: string;
  label: string;
  value: Clock;
  required: boolean;
  onChange: (value: Clock) => void;
}) {
  return (
    <div className="flex max-w-44 flex-wrap items-center gap-1.5 sm:flex-nowrap">
      <input
        aria-describedby={errorId}
        aria-invalid={errorId ? true : undefined}
        aria-label={label}
        className={fieldClass + ' min-w-0 tabular-nums'}
        disabled={disabled}
        inputMode="numeric"
        onChange={(event) => onChange({ ...value, time: formatClockInput(event.target.value) })}
        pattern={clockPattern}
        placeholder="hh:mm"
        required={required}
        value={value.time}
      />
      <select
        aria-label={label + ' AM hoặc PM'}
        className={fieldClass + ' sm:w-20 sm:shrink-0'}
        disabled={disabled}
        onChange={(event) =>
          onChange({ ...value, period: event.target.value === 'PM' ? 'PM' : 'AM' })
        }
        value={value.period}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
      {required ? <RequiredMark /> : null}
    </div>
  );
}

function hasHours(row: DayHours) {
  return Boolean(row.start.time || row.end.time);
}

export default function StaffAvailabilityPage() {
  const [week, setWeek] = useState(() => weekStart(staffDate()));
  const [hours, setHours] = useState<Record<string, DayHours>>({});
  const [submitted, setSubmitted] = useState(false);
  const today = staffDate();
  const data = useOwnWorkWeek(week);
  const refresh = useRefreshWorkforce();
  const saved =
    data.data?.requests.filter(
      ({ kind, status }) => kind === 'AVAILABILITY' && status !== 'WITHDRAWN',
    ) ?? [];
  const closed = data.data?.availabilityClosed === true;
  const enteredDays = Object.entries(hours).filter(([day, row]) => day >= today && hasHours(row));
  const register = useMutation({
    mutationFn: (windows: WorkWindow[]) =>
      postResourceAction('/' + workforce + '/availability', { week, windows }),
    onSuccess: () => {
      setHours({});
      setSubmitted(false);
      notify('Đã đăng ký giờ làm.');

      return refresh();
    },
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => deleteResource(workforce + '/requests', id),
    onSuccess: () => {
      notify('Đã rút khung giờ đăng ký.');

      return refresh();
    },
    onError: (error) => notify(error.message, 'error'),
  });

  function changeWeek(next: string) {
    setWeek(next);
    setHours({});
    setSubmitted(false);
    register.reset();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    register.reset();

    if (!enteredDays.length || enteredDays.some(([, row]) => windowError(row, true))) {
      return;
    }

    register.mutate(
      enteredDays.map(([workDate, row]) => ({
        workDate,
        startTime: time24(row.start),
        endTime: time24(row.end),
      })),
    );
  }

  function update(day: string, side: keyof DayHours, value: Clock) {
    setHours((previous) => ({
      ...previous,
      [day]: { ...(previous[day] ?? emptyDay), [side]: value },
    }));
  }

  return (
    <StaffCard title="Khung giờ theo tuần">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          aria-label="Tuần trước"
          className={secondaryAction}
          disabled={register.isPending}
          onClick={() => changeWeek(addDays(week, -7))}
          type="button"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <span className="text-sm font-semibold" aria-live="polite">
          {displayDay(week)} – {displayDay(addDays(week, 6))}
        </span>
        <button
          aria-label="Tuần sau"
          className={secondaryAction}
          disabled={register.isPending}
          onClick={() => changeWeek(addDays(week, 7))}
          type="button"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mb-4 text-sm text-muted">
        Đăng ký ít nhất 4 tiếng mỗi ngày. Để trống hai ô giờ ở những ngày bạn không đăng ký.
      </p>
      {data.isError ? (
        <p className="error-block mb-4" role="alert">
          {data.error.message}
        </p>
      ) : null}
      {closed ? <p className="mb-4 text-sm text-muted">Tuần này đã công bố lịch.</p> : null}

      <form noValidate onSubmit={submit}>
        <fieldset disabled={closed || register.isPending} className="min-w-0">
          <div className="rounded-xl border border-border">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-surface-hover">
                <tr>
                  <th scope="col" className="w-1/3 p-2 sm:w-1/4 sm:p-3">
                    Ngày
                  </th>
                  <th scope="col" className="p-2 sm:p-3">
                    Giờ bắt đầu
                  </th>
                  <th scope="col" className="p-2 sm:p-3">
                    Giờ kết thúc
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {weekdays.map((label, index) => {
                  const day = addDays(week, index);
                  const row = hours[day] ?? emptyDay;
                  const filled = hasHours(row);
                  const error = day >= today && filled ? windowError(row, submitted) : null;
                  const errorId = error ? `availability-error-${day}` : undefined;

                  return (
                    <tr className="border-t border-border" key={day}>
                      <th scope="row" className="p-2 align-top font-medium sm:p-3">
                        {label}
                        <time className="block text-xs text-muted" dateTime={day}>
                          {displayDay(day)}
                        </time>
                      </th>
                      <td className="p-2 align-top sm:p-3">
                        <TimeField
                          disabled={day < today}
                          errorId={errorId}
                          label={label + ': giờ bắt đầu'}
                          required={filled}
                          value={row.start}
                          onChange={(value) => update(day, 'start', value)}
                        />
                      </td>
                      <td className="p-2 align-top sm:p-3">
                        <TimeField
                          disabled={day < today}
                          errorId={errorId}
                          label={label + ': giờ kết thúc'}
                          required={filled}
                          value={row.end}
                          onChange={(value) => update(day, 'end', value)}
                        />
                        {error ? (
                          <p className="mt-1 text-xs text-danger" id={errorId} role="alert">
                            {error}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {register.error ? (
            <p className="error-block mt-4" role="alert">
              {register.error.message}
            </p>
          ) : null}
          <div className="mt-5 flex justify-center">
            <button
              className="btn btn-primary disabled:opacity-60"
              disabled={!data.isSuccess || !enteredDays.length}
              type="submit"
            >
              <CalendarPlus aria-hidden="true" className="size-4" />
              {register.isPending ? 'Đang đăng ký…' : 'Đăng ký'}
            </button>
          </div>
        </fieldset>
      </form>

      {saved.length ? (
        <section className="mt-6 border-t border-border pt-4">
          <h3 className="font-semibold">Khung giờ đã đăng ký</h3>
          <ul className="mt-2 divide-y divide-border text-sm">
            {saved.map((entry) => (
              <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={entry.id}>
                <span>
                  {displayDay(entry.workDate.slice(0, 10), 'long')} ·{' '}
                  {workWindowLabel(entry.startsAt, entry.endsAt)}
                </span>
                {!closed && entry.status === 'PENDING' && entry.workDate.slice(0, 10) >= today ? (
                  <button
                    className="btn"
                    disabled={withdraw.isPending}
                    onClick={() => withdraw.mutate(entry.id)}
                    type="button"
                  >
                    Rút đăng ký
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </StaffCard>
  );
}
