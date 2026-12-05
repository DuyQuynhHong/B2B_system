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

export function dailyHours(shifts: TimeRow[], attendance: Attendance, now: number) {
  const plan = merge(shifts.map(interval));
  const first = plan[0];
  const last = plan.at(-1);
  const checkIn = attendance?.checkedInAt.getTime();
  const checkOut = attendance?.checkedOutAt?.getTime();
  const recorded =
    checkIn !== undefined && checkOut !== undefined ? [{ start: checkIn, end: checkOut }] : [];
  const gaps = first && last ? subtract([{ start: first.start, end: last.end }], plan) : [];
  const passed = plan.flatMap((slot) => (slot.end <= now ? [slot] : []));

  // An open attendance record only proves the employee was absent before check-in.
  const missing =
    checkIn !== undefined && checkOut === undefined
      ? plan.flatMap((slot) =>
          intersection(slot, { start: slot.start, end: Math.floor(checkIn / minuteMs) * minuteMs }),
        )
      : subtract(
          passed,
          recorded.map(({ start, end }) => ({
            start: Math.floor(start / minuteMs) * minuteMs,
            end: Math.floor(end / minuteMs) * minuteMs,
          })),
        );
  const expectedStart = first?.start;

  return {
    plannedMinutes: minutes(plan),
    workedMinutes: checkOut === undefined ? 0 : minutes(subtract(recorded, gaps)),
    missingMinutes: minutes(missing),
    missingCheckout:
      checkIn !== undefined && checkOut === undefined && (last?.end ?? checkIn + dayMs) <= now,
    late:
      checkIn !== undefined &&
      expectedStart !== undefined &&
      Math.floor(checkIn / minuteMs) > Math.floor(expectedStart / minuteMs),
  };
}
