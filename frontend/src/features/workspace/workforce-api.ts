'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { staffDate, staffTime, useStaffAccount } from '@/app/staff/staff-workspace';
import { getResource } from './retail.api';

export type LocationKind = 'branches' | 'warehouses';

export type Location = { kind: LocationKind; id: string; name: string };

export type LocationSelection = { kind: LocationKind; locationId: string };

export type ShiftTemplateScope = LocationSelection | { kind: 'company' };

export type ShiftTemplate = { id: string; name: string; startTime: string; endTime: string };

export type Person = { id: string; fullName: string };

type ScheduledWindow = { workDate: string; startsAt: string; endsAt: string };

export type Shift = ScheduledWindow & { id: string; users: Person };

export type Week = {
  employees: Person[];
  shifts: Shift[];
};

type Totals = { workedMinutes: number; missingMinutes: number };

export type ReportDay = {
  day: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  hours: Totals & { late: boolean; missingCheckout: boolean };
};

export type MonthlyEmployee = Person & { totals: Totals; days: ReportDay[] };

export const workforce = 'staff-workforce';

export const shiftTemplatesResource = workforce + '/shift-templates';

function useWorkforceQuery<T>(path: string, params: Record<string, string> = {}, enabled = true) {
  const account = useStaffAccount();
  const query = new URLSearchParams(params).toString();

  return useQuery({
    queryKey: [workforce, account, path, query],
    enabled: Boolean(account) && enabled,
    refetchOnMount: 'always',
    queryFn: () => getResource<T>('/' + workforce + '/' + path + (query ? '?' + query : '')),
  });
}

export function useWorkLocations(enabled = true) {
  return useWorkforceQuery<{ managed: boolean; locations: Location[] }>('locations', {}, enabled);
}

export function useShiftTemplates(scope: ShiftTemplateScope | undefined, enabled: boolean) {
  return useWorkforceQuery<ShiftTemplate[]>('shift-templates', scope, Boolean(scope) && enabled);
}

export function shiftTemplateLabel(template: ShiftTemplate) {
  const { name, startTime, endTime } = template;

  return `${name} · ${startTime}–${endTime}`;
}

export function workWindowOrderError(startTime: string, endTime: string) {
  return startTime >= endTime ? 'Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.' : null;
}

export function sameDayWorkWindowError(startTime: string, endTime: string) {
  const orderError = workWindowOrderError(startTime, endTime);

  if (orderError) {
    return orderError;
  }

  const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const duration = toMinutes(endTime) - toMinutes(startTime);

  return duration < 4 * 60 ? 'Khung giờ phải đủ ít nhất 4 tiếng.' : null;
}

export function useWorkWeek(
  location: LocationSelection | undefined,
  week: string,
  enabled: boolean,
) {
  return useWorkforceQuery<Week>('week', { ...location, week }, Boolean(location) && enabled);
}

export function useWorkMonth(
  location: LocationSelection | undefined,
  month: string,
  enabled: boolean,
) {
  return useWorkforceQuery<{ month: string; employees: MonthlyEmployee[] }>(
    'monthly',
    { ...location, month },
    Boolean(location) && enabled && Boolean(month),
  );
}

export function useRefreshWorkforce() {
  const client = useQueryClient();

  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: [workforce] }),
      client.invalidateQueries({ queryKey: ['employee-schedules'] }),
      client.invalidateQueries({ queryKey: ['staff-attendance'] }),
      client.invalidateQueries({ queryKey: ['staff-schedules'] }),
    ]);
}

export function displayMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  return hours ? hours + 'g ' + String(remainder).padStart(2, '0') + 'p' : remainder + 'p';
}

export function workWindowLabel(startsAt: string, endsAt: string) {
  const start = staffTime(startsAt);
  const end = staffTime(endsAt);
  const overnight = staffDate(new Date(startsAt)) !== staffDate(new Date(endsAt));

  return overnight && start === '00:00' && end === '00:00'
    ? 'Cả ngày'
    : start + '–' + end + (overnight ? ' (+1 ngày)' : '');
}
