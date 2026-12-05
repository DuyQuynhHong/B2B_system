import { displayDay } from '@/app/staff/staff-workspace';
import { workWindowLabel, type Week } from '@/features/workspace/workforce-api';

export function WeeklyShifts({ shifts }: Pick<Week, 'shifts'>) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-base font-semibold">Ca đã phân</h2>
      {shifts.length ? (
        <ul className="mt-2 divide-y divide-border">
          {shifts.map((shift) => (
            <li
              className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm"
              key={shift.id}
            >
              <strong className="wrap-anywhere">{shift.users.fullName}</strong>
              <span className="text-muted">
                {displayDay(shift.workDate.slice(0, 10))} ·{' '}
                {workWindowLabel(shift.startsAt, shift.endsAt)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">Chưa có ca trong tuần này.</p>
      )}
    </section>
  );
}
