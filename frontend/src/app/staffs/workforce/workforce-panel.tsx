'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, displayDay, staffDate, weekStart } from '@/app/staff/staff-workspace';
import { useWorkLocations, useWorkMonth, useWorkWeek } from '@/features/workspace/workforce-api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { MonthlyReport } from './monthly-report';
import { ShiftTemplatesButton } from './shift-templates';
import { WeeklyPlan } from './weekly-plan';
import { WorkRequests } from './work-requests';

const tabs = [
  { id: 'plan', label: 'Phân ca tuần' },
  { id: 'requests', label: 'Duyệt yêu cầu' },
  { id: 'monthly', label: 'Chấm công tháng' },
] as const;

export function WorkforcePanel({ weeklyOnly = false }: { weeklyOnly?: boolean }) {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('plan');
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
      {!weeklyOnly ? (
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
      ) : null}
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
                {tab === 'plan' && !weeklyOnly ? <ShiftTemplatesButton scope={selection} /> : null}
                <button
                  aria-label="Tuần trước"
                  className="icon-button"
                  onClick={() => setWeek(addDays(week, -7))}
                  type="button"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-sm font-semibold">
                  {displayDay(week)} – {displayDay(addDays(week, 6))}
                </span>
                <button
                  aria-label="Tuần sau"
                  className="icon-button"
                  onClick={() => setWeek(addDays(week, 7))}
                  type="button"
                >
                  <ChevronRight className="size-4" />
                </button>
                <button
                  className="btn"
                  onClick={() => setWeek(weekStart(staffDate()))}
                  type="button"
                >
                  Tuần này
                </button>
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
          {tab === 'plan' && weekly.data ? (
            <WeeklyPlan
              data={weekly.data}
              key={location.id + ':' + week + ':' + (weekly.data.plan?.version ?? 0)}
              location={selection}
              managed={managed}
              week={week}
            />
          ) : null}
          {tab === 'requests' && weekly.data ? (
            <WorkRequests
              data={weekly.data}
              key={location.id + ':' + week}
              location={selection}
              managed={managed}
            />
          ) : null}
          {tab === 'monthly' && monthly.data ? (
            <MonthlyReport employees={monthly.data.employees} key={location.id + ':' + month} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
