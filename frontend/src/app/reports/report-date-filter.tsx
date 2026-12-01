'use client';

import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import {
  businessDate,
  displayDate,
  displayRange,
  getReportPreset,
  monthStart,
  rangeDays,
  reportPresets,
  shiftDay,
  shiftMonth,
  type ReportDateSelection,
} from './report-dates';
import styles from './report-date-filter.module.css';

const weekdays = ['Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7', 'CN'];
const moveByKey: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};
const monthLabel = new Intl.DateTimeFormat('vi-VN', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function startView(end: string) {
  return shiftMonth(end, -1);
}

export function ReportDateFilter({
  value,
  onApply,
  triggerLabel,
}: {
  value: ReportDateSelection;
  onApply: (range: ReportDateSelection) => void;
  triggerLabel?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const focusCalendar = useRef(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [choosingEnd, setChoosingEnd] = useState(false);
  const [firstMonth, setFirstMonth] = useState(startView(value.to));
  const [focusDay, setFocusDay] = useState(value.to);
  const today = businessDate.format(new Date());
  const latestView = startView(today);

  const position = useCallback(() => {
    if (!trigger.current || !popup.current?.matches(':popover-open')) {
      return;
    }

    const bounds = trigger.current.getBoundingClientRect();
    const panel = popup.current;
    const padding = 12;
    const topSpace = Math.max(0, bounds.top - padding - 8);
    const bottomSpace = Math.max(0, window.innerHeight - bounds.bottom - padding - 8);
    const naturalHeight = panel.scrollHeight + 2;
    const above = naturalHeight > bottomSpace && topSpace > bottomSpace;
    const height = Math.min(naturalHeight, above ? topSpace : bottomSpace);
    const left = Math.max(
      padding,
      Math.min(bounds.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - padding),
    );

    panel.style.top = `${above ? bounds.top - height - 8 : bounds.bottom + 8}px`;
    panel.style.left = `${left}px`;
    panel.style.maxHeight = `${height}px`;
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);

    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open, position]);

  useEffect(() => {
    if (focusCalendar.current) {
      focusCalendar.current = false;
      popup.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDay}"]`)?.focus();
    }
  }, [focusDay, firstMonth]);

  function close() {
    popup.current?.hidePopover();
    trigger.current?.focus();
  }

  function prepare() {
    if (popup.current?.matches(':popover-open')) {
      return;
    }

    setDraft(value);
    setChoosingEnd(false);
    setFirstMonth(startView(value.to));
    setFocusDay(value.to);
  }

  function changeMonth(offset: number) {
    const next = shiftMonth(firstMonth, offset);

    setFirstMonth(next);
    setFocusDay(next);
  }

  function selectDate(date: string) {
    setFocusDay(date);

    if (choosingEnd) {
      setDraft({
        from: date < draft.from ? date : draft.from,
        to: date < draft.from ? draft.from : date,
      });
    } else {
      setDraft({ from: date, to: date });
    }

    setChoosingEnd(!choosingEnd);
  }

  function handleDayKey(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const offset = moveByKey[event.key];

    if (offset === undefined) {
      return;
    }

    event.preventDefault();
    const next = shiftDay(date, offset);

    if (next > today) {
      return;
    }

    focusCalendar.current = true;

    if (next < firstMonth) {
      setFirstMonth(monthStart(next));
    } else if (next >= shiftMonth(firstMonth, 2)) {
      setFirstMonth(startView(next));
    }

    setFocusDay(next);
  }

  return (
    <>
      <button
        aria-controls={id}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`btn ${styles.trigger}`}
        onClick={prepare}
        popoverTarget={id}
        ref={trigger}
        type="button"
      >
        <CalendarDays size={16} />
        <span>{triggerLabel ?? `${displayRange(value)} · ${value.preset ?? 'Tùy chỉnh'}`}</span>
      </button>
      <div
        aria-label="Chọn kỳ báo cáo"
        className={styles.popup}
        id={id}
        onToggle={(event) => {
          const visible = event.currentTarget.matches(':popover-open');

          setOpen(visible);

          if (visible) {
            position();
          }
        }}
        popover="auto"
        ref={popup}
        role="dialog"
      >
        <div className={styles.content}>
          <div aria-label="Khoảng ngày có sẵn" className={styles.presets} role="group">
            {reportPresets.map((preset) => (
              <button
                aria-pressed={draft.preset === preset}
                key={preset}
                onClick={() => {
                  const selection = getReportPreset(preset, today);

                  setDraft(selection);
                  setChoosingEnd(false);
                  setFirstMonth(startView(selection.to));
                  setFocusDay(selection.to);
                }}
                type="button"
              >
                {preset}
              </button>
            ))}
          </div>
          <div className={styles.calendar}>
            <div className={styles.navigation}>
              <button aria-label="Tháng trước" onClick={() => changeMonth(-1)} type="button">
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="Tháng sau"
                disabled={firstMonth >= latestView}
                onClick={() => changeMonth(1)}
                type="button"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <div className={styles.months}>
              {[firstMonth, shiftMonth(firstMonth, 1)].map((month) => {
                const weekday = (new Date(month).getUTCDay() + 6) % 7;
                const label = monthLabel.format(new Date(month));

                return (
                  <section aria-label={label} className={styles.month} key={month}>
                    <h3>{label}</h3>
                    <div className={styles.week} aria-hidden="true">
                      {weekdays.map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                    <div className={styles.days}>
                      {Array.from({ length: 42 }, (_, index) => {
                        const date = shiftDay(month, index - weekday);

                        if (monthStart(date) !== month) {
                          return (
                            <span aria-hidden="true" className={styles.outsideDay} key={date}>
                              {Number(date.slice(-2))}
                            </span>
                          );
                        }

                        const selected = date >= draft.from && date <= draft.to;

                        return (
                          <button
                            aria-current={date === today ? 'date' : undefined}
                            aria-label={displayDate(date)}
                            aria-pressed={selected}
                            className={styles.day}
                            data-date={date}
                            data-end={date === draft.to}
                            data-start={date === draft.from}
                            disabled={date > today}
                            key={date}
                            onClick={() => selectDate(date)}
                            onKeyDown={(event) => handleDayKey(event, date)}
                            tabIndex={date === focusDay ? 0 : -1}
                            type="button"
                          >
                            <span>{Number(date.slice(-2))}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
        <footer className={styles.footer}>
          <p aria-live="polite">
            {displayRange(draft)} ({rangeDays(draft)} ngày)
            {choosingEnd ? <small>Chọn ngày kết thúc hoặc áp dụng một ngày.</small> : null}
          </p>
          <div className={styles.actions}>
            <button className="btn" onClick={close} type="button">
              Hủy
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                onApply(draft);
                close();
              }}
              type="button"
            >
              Áp dụng
            </button>
          </div>
        </footer>
      </div>
    </>
  );
}
