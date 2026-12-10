import { ScheduleStatus } from '../../../../generated/prisma/enums.js';
import { invalid } from '../../retail/retail.validation.js';

export const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

export type Interval = { start: number; end: number };
type TimeRow = { startsAt: Date; endsAt: Date };

export function localDay(now = new Date()) {
  return new Date(now.getTime() + 7 * 60 * minuteMs).toISOString().slice(0, 10);
}

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function attendanceDayLockKey(workDate: Date) {
  return 'staff-attendance:' + dayKey(workDate);
}

export function plusDays(day: string, count: number) {
  return dayKey(new Date(Date.parse(day) + count * dayMs));
}

export function localTimestamp(day: string, time: string) {
  return new Date(day + 'T' + time + ':00+07:00');
}

export function weekRange(week: string) {
  const start = new Date(week);

  if (start.getUTCDay() !== 1) {
    invalid('Chọn ngày thứ Hai bắt đầu tuần.');
  }

  return { gte: start, lt: new Date(plusDays(week, 7)) };
}

const sameDayOrderMessage = 'Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.';

export function sameDayWindowTimes(day: string, start: string, end: string) {
  if (start >= end) {
    invalid(`Ngày ${day}: ${sameDayOrderMessage}`);
  }

  return { startsAt: localTimestamp(day, start), endsAt: localTimestamp(day, end) };
}

export function validateShiftWorkDate(workDate: string, start: string, end: string) {
  const startTime = new Date(start);
  const endTime = new Date(end);
  const day = new Date(workDate);

  if (!(endTime > startTime)) {
    invalid(sameDayOrderMessage);
  }

  if (
    !Number.isFinite(day.getTime()) ||
    localDay(startTime) !== dayKey(day) ||
    localDay(endTime) !== dayKey(day)
  ) {
    invalid('Giờ bắt đầu và kết thúc phải nằm trong ngày làm việc theo giờ Việt Nam.');
  }
}

export function sameDayWorkWindowError(start: string, end: string) {
  if (start >= end) {
    return sameDayOrderMessage;
  }

  const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const duration = toMinutes(end) - toMinutes(start);

  return duration < 4 * 60 ? 'Khung giờ phải đủ ít nhất 4 tiếng.' : null;
}

export function interval(row: TimeRow): Interval {
  return { start: row.startsAt.getTime(), end: row.endsAt.getTime() };
}

export function overlap(a: Interval, b: Interval) {
  return a.start < b.end && b.start < a.end;
}

export function intersection(a: Interval, b: Interval): Interval[] {
  if (!overlap(a, b)) {
    return [];
  }

  return [{ start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) }];
}

export function merge(intervals: Interval[]) {
  const ordered = intervals
    .filter(({ start, end }) => end > start)
    .sort((a, b) => a.start - b.start);
  const result: Interval[] = [];

  for (const item of ordered) {
    const last = result.at(-1);

    if (last && last.end >= item.start) {
      last.end = Math.max(last.end, item.end);
    } else {
      result.push({ ...item });
    }
  }

  return result;
}

export function subtract(source: Interval[], removed: Interval[]) {
  let remaining = source;

  for (const trim of merge(removed)) {
    remaining = remaining.flatMap((part) => {
      if (!overlap(part, trim)) {
        return [part];
      }

      return [
        { start: part.start, end: Math.max(part.start, trim.start) },
        { start: Math.min(part.end, trim.end), end: part.end },
      ].filter(({ start, end }) => end > start);
    });
  }

  return remaining;
}

export function minutes(intervals: Interval[]) {
  return Math.round(
    merge(intervals).reduce((total, item) => total + item.end - item.start, 0) / minuteMs,
  );
}

type Attendance = { checkedInAt: Date; checkedOutAt: Date | null } | undefined;

type ShiftAssessment = {
  status: ScheduleStatus;
  missing: Interval[];
  late: boolean;
  earlyCheckout: boolean;
  missingCheckout: boolean;
};

function minuteStart(value: number) {
  return Math.floor(value / minuteMs) * minuteMs;
}

function attendanceTimes(attendance: Attendance, now: number) {
  const checkIn = attendance?.checkedInAt.getTime();
  const checkOut = attendance?.checkedOutAt?.getTime();

  return {
    checkIn: checkIn !== undefined && checkIn <= now ? checkIn : undefined,
    open: checkOut === undefined || checkOut > now,
    recorded:
      checkIn !== undefined && checkOut !== undefined && checkIn < checkOut && checkOut <= now
        ? { start: checkIn, end: checkOut }
        : undefined,
  };
}

function assessShift(
  slot: Interval,
  { checkIn, open, recorded }: ReturnType<typeof attendanceTimes>,
  now: number,
): ShiftAssessment {
  if (recorded && overlap(slot, recorded)) {
    const start = minuteStart(recorded.start);
    const end = minuteStart(recorded.end);
    const late = start > minuteStart(slot.start);
    const earlyCheckout = end < minuteStart(slot.end);
    const credited = { start: late ? start : slot.start, end: earlyCheckout ? end : slot.end };

    return {
      status: late || earlyCheckout ? ScheduleStatus.INSUFFICIENT_HOURS : ScheduleStatus.FULL_HOURS,
      missing: subtract([slot], [credited]),
      late,
      earlyCheckout,
      missingCheckout: false,
    };
  }

  const ended = slot.end <= now;
  const checkedInOnly = open && checkIn !== undefined;
  const late = checkedInOnly && minuteStart(checkIn) > minuteStart(slot.start);
  const missingBeforeCheckIn = late
    ? intersection(slot, { start: slot.start, end: minuteStart(checkIn) })
    : [];

  return {
    status: ended ? ScheduleStatus.NOT_WORKED : ScheduleStatus.SCHEDULED,
    missing: ended ? [slot] : missingBeforeCheckIn,
    late,
    earlyCheckout: false,
    missingCheckout: ended && checkedInOnly,
  };
}

export function shiftAttendance(
  shift: TimeRow & { status?: ScheduleStatus },
  attendance: Attendance,
  now: number,
) {
  if (shift.status === ScheduleStatus.CANCELLED) {
    return {
      status: shift.status,
      missingMinutes: 0,
      late: false,
      earlyCheckout: false,
      missingCheckout: false,
    };
  }

  const { missing, ...result } = assessShift(
    interval(shift),
    attendanceTimes(attendance, now),
    now,
  );

  return { ...result, missingMinutes: minutes(missing) };
}

export function dailyHours(shifts: TimeRow[], attendance: Attendance, now: number) {
  const slots = shifts.map(interval);
  const plan = merge(slots);
  const first = plan[0];
  const last = plan.at(-1);
  const punches = attendanceTimes(attendance, now);
  const { checkIn, open, recorded } = punches;
  const assessments = slots.map((slot) => assessShift(slot, punches, now));
  const gaps = first && last ? subtract([{ start: first.start, end: last.end }], plan) : [];
  const worked = recorded
    ? { start: recorded.start, end: Math.min(recorded.end, last?.end ?? recorded.end) }
    : undefined;

  return {
    plannedMinutes: minutes(plan),
    workedMinutes: worked ? minutes(subtract([worked], gaps)) : 0,
    missingMinutes: minutes(assessments.flatMap(({ missing }) => missing)),
    earlyCheckout: assessments.some(({ earlyCheckout }) => earlyCheckout),
    missingCheckout:
      assessments.some(({ missingCheckout }) => missingCheckout) ||
      (!last && checkIn !== undefined && open && checkIn + dayMs <= now),
    late:
      checkIn !== undefined &&
      first !== undefined &&
      minuteStart(checkIn) > minuteStart(first.start),
  };
}
