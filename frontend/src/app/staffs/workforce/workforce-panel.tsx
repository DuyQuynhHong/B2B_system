'use client';

import { useState } from 'react';
import { staffDate, weekStart } from '@/app/staff/staff-workspace';
import { useWorkLocations, useWorkMonth, useWorkWeek } from '@/features/workspace/workforce-api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { MonthlyReport } from './monthly-report';
import { ShiftTemplatesButton } from './shift-templates';
import { WeekControls } from './week-controls';
import { WeeklyAssignmentButton } from './weekly-assignment';
import { WeeklyShifts } from './weekly-shifts';

const tabs = [
  { id: 'week', label: 'Lịch tuần' },
  { id: 'monthly', label: 'Chấm công tháng' },
] as const;

export function WorkforcePanel() {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('week');
  const [locationId, setLocationId] = useState('');
  const [week, setWeek] = useState(() => weekStart(staffDate()));
  const [month, setMonth] = useState(() => staffDate().slice(0, 7));
  const workspaceLocation = useWorkspaceLocation();
  const places = useWorkLocations();
  const location =
    places.data?.locations.find(({ id }) => id === locationId) ??
    places.data?.locations.find(({ id }) => id === workspaceLocation?.id) ??
    places.data?.locations[0];
  const selection = location ? { locationId: location.id, kind: location.kind } : undefined;
  const managed = places.data?.managed === true;
  const weekly = useWorkWeek(selection, week, tab !== 'monthly');
  const monthly = useWorkMonth(selection, month, tab === 'monthly');
  const active = tab === 'monthly' ? monthly : weekly;

  return (
    <div className="grid min-w-0 gap-6">
      <div aria-label="Nội dung quản lý" className="flex flex-wrap gap-2" role="group">
        {tabs.map(({ id, label }) => (
          <button
            aria-pressed={tab === id}
            className={tab === id ? 'btn btn-primary' : 'btn'}
            key={id}
            onClick={() => setTab(id)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      {places.isError ? (
        <p className="error-block" role="alert">
          {places.error.message}
        </p>
      ) : null}
      {places.isPending ? (
        <p className="text-sm text-muted" role="status">
          Đang tải địa điểm…
        </p>
      ) : null}
      {places.isSuccess && !location ? (
        <p className="text-sm text-muted">Chưa có địa điểm làm việc.</p>
      ) : null}
      {location && selection ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            {managed ? (
              <p className="text-sm font-semibold">
                {location.name} · {location.kind === 'branches' ? 'Chi nhánh' : 'Kho'}
              </p>
            ) : (
              <label className="field min-w-0 max-w-full">
                <span>Địa điểm</span>
                <select
                  className="input max-w-full"
                  value={location.id}
                  onChange={(event) => setLocationId(event.target.value)}
                >
                  {places.data?.locations.map((place) => (
                    <option key={place.id} value={place.id}>
                      {place.name} · {place.kind === 'branches' ? 'Chi nhánh' : 'Kho'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {tab === 'monthly' ? (
              <label className="field">
                <span>Tháng</span>
                <input
                  className="input"
                  onChange={(event) => setMonth(event.target.value)}
                  type="month"
                  value={month}
                />
              </label>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <ShiftTemplatesButton scope={selection} />
                <WeekControls onChange={setWeek} week={week} />
                <WeeklyAssignmentButton
                  initialWeek={week}
                  location={selection}
                  onAssigned={(day) => setWeek(weekStart(day))}
                />
              </div>
            )}
          </div>
          {active.isError ? (
            <div className="error-block" role="alert">
              {active.error.message}
              <button
                className="ml-2 underline"
                onClick={() => void active.refetch()}
                type="button"
              >
                Thử lại
              </button>
            </div>
          ) : null}
          {active.isFetching && !active.data ? (
            <p className="text-sm text-muted" role="status">
              Đang tải dữ liệu…
            </p>
          ) : null}
          {tab === 'week' && weekly.data ? <WeeklyShifts shifts={weekly.data.shifts} /> : null}
          {tab === 'monthly' && monthly.data ? (
            <MonthlyReport employees={monthly.data.employees} key={location.id + ':' + month} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
