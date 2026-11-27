export const reportPresets = [
  '7 ngày qua',
  '30 ngày qua',
  '90 ngày qua',
  'Tháng này',
  'Tháng trước',
  'Năm nay',
  '12 tháng qua',
] as const;

export type ReportPreset = (typeof reportPresets)[number];

export type DateRange = { from: string; to: string };

export type ReportDateSelection = DateRange & { preset?: ReportPreset };

export const businessDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const dayMs = 86_400_000;

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function monthStart(date: string) {
  return `${date.slice(0, 7)}-01`;
}

export function shiftMonth(month: string, offset: number) {
  const date = new Date(monthStart(month));

  date.setUTCMonth(date.getUTCMonth() + offset);

  return isoDate(date);
}

export function shiftDay(date: string, offset: number) {
  return isoDate(new Date(Date.parse(date) + offset * dayMs));
}

export function rangeDays({ from, to }: DateRange) {
  return (Date.parse(to) - Date.parse(from)) / dayMs + 1;
}

export function getReportPreset(
  preset: ReportPreset,
  today = businessDate.format(new Date()),
): ReportDateSelection {
  const month = monthStart(today);
  let to = today;
  let from = month;

  switch (preset) {
    case '7 ngày qua':
      from = shiftDay(today, -6);
      break;
    case '30 ngày qua':
      from = shiftDay(today, -29);
      break;
    case '90 ngày qua':
      from = shiftDay(today, -89);
      break;
    case 'Tháng trước':
      from = shiftMonth(month, -1);
      to = shiftDay(month, -1);
      break;
    case 'Năm nay':
      from = `${today.slice(0, 4)}-01-01`;
      break;
    case '12 tháng qua': {
      const lastYearMonth = shiftMonth(month, -12);
      const lastDay = Number(shiftDay(shiftMonth(lastYearMonth, 1), -1).slice(-2));
      const day = Math.min(Number(today.slice(-2)), lastDay);

      from = `${lastYearMonth.slice(0, 7)}-${String(day).padStart(2, '0')}`;
      break;
    }

    case 'Tháng này':
      break;
  }

  return { from, to, preset };
}

export function displayDate(value: string) {
  return value.split('-').reverse().join('/');
}

export function displayRange({ from, to }: DateRange) {
  return `${displayDate(from)} – ${displayDate(to)}`;
}

export function previousRange(range: DateRange): DateRange {
  return { from: shiftDay(range.from, -rangeDays(range)), to: shiftDay(range.from, -1) };
}
