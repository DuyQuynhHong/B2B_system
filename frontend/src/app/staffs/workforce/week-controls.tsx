'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, displayDay, staffDate, weekStart } from '@/app/staff/staff-workspace';

export function WeekControls({
  week,
  onChange,
  disabled = false,
}: {
  week: string;
  onChange: (week: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tuần làm việc">
      <button
        aria-label="Tuần trước"
        className="icon-button"
        disabled={disabled}
        onClick={() => onChange(addDays(week, -7))}
        type="button"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </button>
      <span className="text-sm font-semibold tabular-nums" aria-live="polite">
        {displayDay(week)} – {displayDay(addDays(week, 6))}
      </span>
      <button
        aria-label="Tuần sau"
        className="icon-button"
        disabled={disabled}
        onClick={() => onChange(addDays(week, 7))}
        type="button"
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
      <button
        className="btn"
        disabled={disabled}
        onClick={() => onChange(weekStart(staffDate()))}
        type="button"
      >
        Tuần này
      </button>
    </div>
  );
}
