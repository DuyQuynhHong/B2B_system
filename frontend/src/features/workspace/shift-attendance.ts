import { Check, Clock3, Minus, X } from 'lucide-react';

export const shiftStatus = {
  SCHEDULED: {
    label: 'Đã phân ca',
    className: 'border-primary/40 bg-primary/10 text-primary',
    icon: null,
  },
  FULL_HOURS: {
    label: 'Đủ giờ',
    className: 'border-success/40 bg-success-bg text-success',
    icon: Check,
  },
  INSUFFICIENT_HOURS: {
    label: 'Không đủ giờ',
    className: 'border-warning/40 bg-warning-bg text-warning',
    icon: Clock3,
  },
  NOT_WORKED: {
    label: 'Không làm',
    className: 'border-error-border bg-error-bg text-(--error-strong)',
    icon: X,
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'border-border bg-surface-hover text-muted',
    icon: Minus,
  },
};

export type ScheduleStatus = keyof typeof shiftStatus;

export type ShiftAttendance = {
  status: ScheduleStatus;
  missingMinutes: number;
  late: boolean;
  earlyCheckout: boolean;
  missingCheckout: boolean;
};

export function shiftAttendanceReason(attendance: ShiftAttendance) {
  if (attendance.status === 'NOT_WORKED') {
    return attendance.missingCheckout ? 'Thiếu check-out' : 'Không có chấm công trong ca';
  }

  return [attendance.late && 'Vào muộn', attendance.earlyCheckout && 'Ra sớm']
    .filter(Boolean)
    .join(', ');
}
