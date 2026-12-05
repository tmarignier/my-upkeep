import { describe, expect, it } from 'vitest';
import { componentMileage, componentReadings, type MountPeriod } from '../server/component-mileage.ts';
import { checkMount, checkRemove } from '../server/components.ts';
import { computeSchedule } from '../server/schedule.ts';

const READINGS = [
  { readOn: '2025-11-01', mileage: 50_000 },
  { readOn: '2026-01-15', mileage: 52_000 },
  { readOn: '2026-04-01', mileage: 54_000 },
  { readOn: '2026-08-01', mileage: 58_000 },
  { readOn: '2026-11-10', mileage: 61_000 },
  { readOn: '2026-12-01', mileage: 62_000 },
];

const winter = (periods: Partial<MountPeriod>[]): MountPeriod[] =>
  periods.map((p) => ({ mountedOn: '2025-11-01', mountedMileage: null, removedOn: null, removedMileage: null, ...p }));

describe('componentReadings', () => {
  it('counts only the km driven while mounted', () => {
    const mounts = winter([
      { mountedOn: '2025-11-01', mountedMileage: 50_000, removedOn: '2026-04-01', removedMileage: 54_000 },
      { mountedOn: '2026-11-10', mountedMileage: 61_000 },
    ]);
    const points = componentReadings(READINGS, mounts, '2026-12-04');
    expect(points).toEqual([
      { readOn: '2025-11-01', mileage: 0 },
      { readOn: '2026-01-15', mileage: 2_000 },
      { readOn: '2026-04-01', mileage: 4_000 },
      { readOn: '2026-04-01', mileage: 4_000 },
      { readOn: '2026-11-10', mileage: 4_000 },
      { readOn: '2026-12-01', mileage: 5_000 },
    ]);
    expect(componentMileage(points)).toBe(5_000);
  });

  it('uses the reading of the day when the mileage was not given', () => {
    const mounts = winter([{ mountedOn: '2026-01-20', removedOn: '2026-08-10' }]);
    // 52 000 on 2026-01-15 when mounted, 58 000 on 2026-08-01 when removed.
    expect(componentMileage(componentReadings(READINGS, mounts, '2026-12-04'))).toBe(6_000);
  });

  it('adds a point today while stored, so its mileage is known to be current', () => {
    const mounts = winter([{ mountedOn: '2025-11-01', mountedMileage: 50_000, removedOn: '2026-04-01', removedMileage: 54_000 }]);
    expect(componentReadings(READINGS, mounts, '2026-12-04').at(-1)).toEqual({ readOn: '2026-12-04', mileage: 4_000 });
  });

  it('counts nothing for a component never mounted, or mounted without any known mileage', () => {
    expect(componentReadings(READINGS, [], '2026-12-04')).toEqual([{ readOn: '2026-12-04', mileage: 0 }]);
    const early = winter([{ mountedOn: '2020-01-01' }]);
    expect(componentMileage(componentReadings([], early, '2026-12-04'))).toBe(0);
  });

  it('never goes down when a reading is lower than the mounting mileage', () => {
    const mounts = winter([{ mountedOn: '2026-01-15', mountedMileage: 53_000 }]);
    const points = componentReadings(READINGS, mounts, '2026-12-04');
    expect(points.map((p) => p.mileage)).toEqual([0, 1_000, 5_000, 8_000, 9_000]);
  });

  it('feeds the due date of a component task by its own km', () => {
    const mounts = winter([
      { mountedOn: '2025-11-01', mountedMileage: 50_000, removedOn: '2026-04-01', removedMileage: 54_000 },
      { mountedOn: '2026-11-10', mountedMileage: 61_000 },
    ]);
    const schedule = computeSchedule({
      task: {
        intervalMonths: null,
        intervalKm: 5_500,
        dueOn: null,
        dueMileage: null,
        baselineOn: null,
        baselineMileage: null,
        soonDays: 30,
        soonKm: 1_000,
        snoozedUntil: null,
        createdOn: '2025-11-01',
      },
      lastDone: null,
      readings: componentReadings(READINGS, mounts, '2026-12-04'),
      inServiceOn: null,
      today: '2026-12-04',
    });
    expect(schedule).toMatchObject({ dueMileage: 5_500, remainingKm: 500, status: 'soon', baselineMileage: 0 });
  });
});

describe('mount checks', () => {
  const stored = winter([{ mountedOn: '2025-11-01', mountedMileage: 50_000, removedOn: '2026-04-01', removedMileage: 54_000 }]);
  const mounted = winter([{ mountedOn: '2026-11-10', mountedMileage: 61_000 }]);

  it('mounts a stored component, not before its last removal', () => {
    expect(checkMount([], '2026-01-01')).toBeNull();
    expect(checkMount(stored, '2026-11-10')).toBeNull();
    expect(checkMount(stored, '2026-03-01')).toBe('before_last_removal');
    expect(checkMount(mounted, '2026-12-01')).toBe('already_mounted');
  });

  it('removes a mounted component, not before it was mounted nor at a lower mileage', () => {
    expect(checkRemove(stored, '2026-12-01', null)).toBe('not_mounted');
    expect(checkRemove([], '2026-12-01', null)).toBe('not_mounted');
    expect(checkRemove(mounted, '2026-11-01', null)).toBe('before_mounting');
    expect(checkRemove(mounted, '2026-12-01', 60_000)).toBe('lower_than_mounting');
    expect(checkRemove(mounted, '2026-12-01', 62_000)).toBeNull();
  });
});
