'use client';

import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/auth/auth.store';
import { getResource, listResource } from '@/features/workspace/retail.api';

const timeZone = 'Asia/Ho_Chi_Minh';
const vietnamDay = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' });
const vietnamTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function staffDate(date = new Date()) {
  return vietnamDay.format(date);
}

export function staffTime(date: string | Date) {
  return vietnamTime.format(new Date(date));
}

export function calendarDate(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

export function addDays(day: string, days: number) {
  const date = calendarDate(day);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

export function weekStart(day: string) {
  const weekday = calendarDate(day).getUTCDay();

  return addDays(day, -((weekday + 6) % 7));
}

export function displayDay(day: string, weekday?: 'long' | 'short') {
  return calendarDate(day).toLocaleDateString('vi-VN', {
    timeZone: 'UTC',
    weekday,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export type StaffSchedule = {
  id: string;
  workDate: string;
  startsAt: string;
  endsAt: string;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  note: string | null;
};

export const scheduleStatus = {
  SCHEDULED: 'Đã phân công',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function useStaffAccount() {
  const user = useAuthStore((state) => state.session?.user);

  return user ? `${user.businessId}:${user.id}` : '';
}

export function useStaffSchedules(from: string, to: string) {
  const account = useStaffAccount();

  return useQuery({
    queryKey: ['staff-schedules', account, from, to],
    enabled: Boolean(account),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const filters = { from, to, limit: 100, direction: 'asc' };
      const first = await listResource('employee-schedules/me', filters);
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) =>
          listResource('employee-schedules/me', { ...filters, page: index + 2 }),
        ),
      );

      return [first, ...rest].flatMap((page) => page.data as unknown as StaffSchedule[]);
    },
  });
}

export type Attendance = {
  id: string;
  workDate: string;
  checkedInAt: string;
  checkedOutAt: string | null;
};

type AttendanceHistory = {
  records: Attendance[];
  holidays: { id: string; holidayDate: string; name: string }[];
};

export type StaffScheduleRequest = {
  id: string;
  workDate: string;
  startsAt: string;
  endsAt: string;
  note: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  user: { fullName: string };
  branch: { name: string };
};

export const requestStatus = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  WITHDRAWN: 'Đã rút',
};

export const staffRequestsResource = 'staff/schedule-requests';

export const staffRequestsKey = ['staff-schedule-requests'];

export function useAttendance(day: string) {
  const account = useStaffAccount();

  return useQuery({
    queryKey: ['staff-attendance', account, day],
    enabled: Boolean(account),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    queryFn: () => getResource<Attendance | null>('/staff/attendance/today'),
  });
}

export function useAttendanceHistory(from: string, to: string) {
  const account = useStaffAccount();

  return useQuery({
    queryKey: ['staff-attendance', account, 'history', from, to],
    enabled: Boolean(account),
    queryFn: () => getResource<AttendanceHistory>(`/staff/attendance?from=${from}&to=${to}`),
  });
}

export function useStaffRequests(page: number, manage = false, enabled = true) {
  const account = useStaffAccount();

  return useQuery({
    queryKey: [...staffRequestsKey, account, manage, page],
    enabled: Boolean(account) && enabled,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const result = await listResource(
        manage ? staffRequestsResource + '/review' : staffRequestsResource,
        { page },
      );

      return { ...result, data: result.data as unknown as StaffScheduleRequest[] };
    },
  });
}
