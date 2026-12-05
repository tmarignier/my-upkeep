// Kilometres travelled by a component (winter tyres, bike chain): only the
// kilometres of the vehicle while the component was mounted count. Pure
// logic: no HTTP, no SQLite, no clock; today is always a parameter.
import type { ReadingPoint } from './schedule.ts';

export type MountPeriod = {
  mountedOn: string;
  /** Vehicle mileage when mounted; the reading of that day is used when unknown. */
  mountedMileage: number | null;
  removedOn: string | null;
  removedMileage: number | null;
};

function byDate(a: ReadingPoint, b: ReadingPoint): number {
  return a.readOn === b.readOn ? a.mileage - b.mileage : a.readOn < b.readOn ? -1 : 1;
}

/** Vehicle mileage on a given day: the latest reading on or before it. */
function vehicleMileageOn(sorted: readonly ReadingPoint[], date: string): number | null {
  let result: number | null = null;
  for (const reading of sorted) {
    if (reading.readOn > date) break;
    result = reading.mileage;
  }
  return result;
}

/**
 * The component's own readings, in kilometres travelled by the component:
 * one point when mounted, one per vehicle reading while mounted, one when
 * removed, and one today while stored (its mileage is known not to change).
 * They feed computeSchedule like the readings of an equipment.
 */
export function componentReadings(
  vehicleReadings: readonly ReadingPoint[],
  mounts: readonly MountPeriod[],
  today: string,
): ReadingPoint[] {
  const readings = [...vehicleReadings].sort(byDate);
  const periods = [...mounts].sort((a, b) => (a.mountedOn < b.mountedOn ? -1 : a.mountedOn > b.mountedOn ? 1 : 0));
  const points: ReadingPoint[] = [];
  let total = 0;
  for (const period of periods) {
    const start = period.mountedMileage ?? vehicleMileageOn(readings, period.mountedOn);
    points.push({ readOn: period.mountedOn, mileage: total });
    if (start === null) {
      // No mileage known when mounted: nothing can be counted for this period.
      if (period.removedOn !== null) points.push({ readOn: period.removedOn, mileage: total });
      continue;
    }
    let travelled = 0;
    for (const reading of readings) {
      if (reading.readOn <= period.mountedOn) continue;
      if (period.removedOn !== null && reading.readOn > period.removedOn) break;
      travelled = Math.max(travelled, reading.mileage - start);
      points.push({ readOn: reading.readOn, mileage: total + travelled });
    }
    if (period.removedOn !== null) {
      const end = period.removedMileage ?? vehicleMileageOn(readings, period.removedOn) ?? start;
      travelled = Math.max(travelled, end - start);
      points.push({ readOn: period.removedOn, mileage: total + travelled });
    }
    total += travelled;
  }
  const last = periods.at(-1);
  if (!last || last.removedOn !== null) {
    points.push({ readOn: today, mileage: total });
  }
  return points;
}

/** Kilometres travelled by the component so far. */
export function componentMileage(points: readonly ReadingPoint[]): number {
  return points.reduce((max, point) => Math.max(max, point.mileage), 0);
}
