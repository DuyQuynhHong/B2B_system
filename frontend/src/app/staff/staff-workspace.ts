'use client';

import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { useAuthStore } from '@/features/auth/auth.store';
import { listResource } from '@/features/workspace/retail.api';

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

type StaffSchedule = {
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

type Attendance = { checkedInAt: string; checkedOutAt?: string };

export type ShiftDraft = {
  id: string;
  date: string;
  startsAt: string;
  endsAt: string;
  note: string;
};

type LocalWorkspace = {
  attendance: Record<string, Attendance>;
  drafts: Record<string, ShiftDraft[]>;
  recordAttendance: (key: string, now: string) => void;
  saveDraft: (account: string, draft: ShiftDraft) => void;
  removeDraft: (account: string, draftId: string) => void;
};

export const useStaffLocal = create<LocalWorkspace>()(
  persist(
    (set) => ({
      attendance: {},
      drafts: {},
      recordAttendance: (key, now) =>
        set((state) => {
          const current = state.attendance[key];

          if (current?.checkedOutAt) {
            return state;
          }

          return {
            attendance: {
              ...state.attendance,
              [key]: current ? { ...current, checkedOutAt: now } : { checkedInAt: now },
            },
          };
        }),
      saveDraft: (account, draft) =>
        set((state) => ({
          drafts: {
            ...state.drafts,
            [account]: [
              ...(state.drafts[account] ?? []).filter((item) => item.id !== draft.id),
              draft,
            ],
          },
        })),
      removeDraft: (account, draftId) =>
        set((state) => ({
          drafts: {
            ...state.drafts,
            [account]: (state.drafts[account] ?? []).filter((draft) => draft.id !== draftId),
          },
        })),
    }),
    { name: 'ikiot-staff-local' },
  ),
);
