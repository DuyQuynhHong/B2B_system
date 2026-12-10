import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyHours, shiftAttendance } from './workforce-time.js';

function at(time: string) {
  return new Date(`2026-12-08T${time}+07:00`);
}

const morning = { startsAt: at('08:00:00'), endsAt: at('12:00:00') };
const endOfDay = at('21:00:00').getTime();

test('classifies both punches against the shift at the displayed minute precision', () => {
  const cases = [
    { in: '08:00:39', out: '12:00:15', status: 'FULL_HOURS', missing: 0 },
    { in: '07:45:00', out: '12:15:00', status: 'FULL_HOURS', missing: 0 },
    { in: '08:15:49', out: '12:00:00', status: 'INSUFFICIENT_HOURS', missing: 15 },
    { in: '08:00:00', out: '11:45:00', status: 'INSUFFICIENT_HOURS', missing: 15 },
    { in: '08:15:00', out: '11:40:00', status: 'INSUFFICIENT_HOURS', missing: 35 },
    { in: '13:00:00', out: '17:00:00', status: 'NOT_WORKED', missing: 240 },
  ];

  for (const sample of cases) {
    const record = { checkedInAt: at(sample.in), checkedOutAt: at(sample.out) };
    const shift = shiftAttendance(morning, record, endOfDay);

    assert.equal(shift.status, sample.status);
    assert.equal(shift.missingMinutes, sample.missing);
    assert.equal(dailyHours([morning], record, endOfDay).missingMinutes, sample.missing);
  }
});

test('charges the full ended shift for absences and missing checkout, with no charge for cancellations', () => {
  const checkedIn = { checkedInAt: at('08:15:00'), checkedOutAt: null };
  const absent = shiftAttendance(morning, undefined, endOfDay);
  const missingCheckout = shiftAttendance(morning, checkedIn, endOfDay);
  const ongoing = shiftAttendance(morning, checkedIn, at('10:00:00').getTime());
  const cancelled = shiftAttendance({ ...morning, status: 'CANCELLED' }, undefined, endOfDay);

  assert.deepEqual(
    [absent.status, absent.missingMinutes, absent.missingCheckout],
    ['NOT_WORKED', 240, false],
  );
  assert.deepEqual(
    [missingCheckout.status, missingCheckout.missingMinutes, missingCheckout.missingCheckout],
    ['NOT_WORKED', 240, true],
  );
  assert.deepEqual(
    [ongoing.status, ongoing.missingMinutes, ongoing.missingCheckout],
    ['SCHEDULED', 15, false],
  );
  assert.deepEqual([cancelled.status, cancelled.missingMinutes], ['CANCELLED', 0]);
  assert.equal(dailyHours([morning], checkedIn, endOfDay).workedMinutes, 0);
});

test('only charges the unworked second shift after it ends and excludes breaks from worked minutes', () => {
  const afternoon = { startsAt: at('13:00:00'), endsAt: at('17:00:00') };
  const adjacent = { ...afternoon, startsAt: morning.endsAt };
  const firstOnly = { checkedInAt: at('08:00:00'), checkedOutAt: at('12:00:00') };
  const both = { checkedInAt: at('08:15:00'), checkedOutAt: at('16:40:00') };
  const duringAfternoon = at('14:00:00').getTime();

  assert.equal(shiftAttendance(afternoon, firstOnly, duringAfternoon).status, 'SCHEDULED');
  assert.equal(dailyHours([morning, adjacent], firstOnly, duringAfternoon).missingMinutes, 0);
  assert.equal(dailyHours([morning, afternoon], firstOnly, endOfDay).missingMinutes, 240);
  assert.deepEqual(dailyHours([morning, afternoon], both, endOfDay), {
    plannedMinutes: 480,
    workedMinutes: 445,
    missingMinutes: 35,
    earlyCheckout: true,
    missingCheckout: false,
    late: true,
  });
});

test('stops crediting work at the last scheduled end when checkout is late', () => {
  const afternoon = { startsAt: at('13:00:00'), endsAt: at('17:00:00') };
  const onTime = { checkedInAt: at('08:00:00'), checkedOutAt: at('18:00:00') };
  const late = { ...onTime, checkedInAt: at('08:15:00') };

  assert.equal(dailyHours([morning, afternoon], onTime, endOfDay).workedMinutes, 480);
  assert.equal(dailyHours([morning, afternoon], late, endOfDay).workedMinutes, 465);
  assert.equal(dailyHours([morning, afternoon], late, endOfDay).missingMinutes, 15);
  assert.equal(dailyHours([], onTime, endOfDay).workedMinutes, 600);
});
