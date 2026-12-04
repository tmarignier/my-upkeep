// Due dates and statuses of maintenance tasks. Pure logic: no HTTP, no
// SQLite, no clock; today is always a parameter.
import { addDays, addMonths, daysBetween } from '../shared/dates.ts';
import type { TaskSchedule, TaskStatus } from '../shared/schedule.ts';

export type ScheduleTask = {
  intervalMonths: number | null;
  intervalKm: number | null;
  dueOn: string | null;
  dueMileage: number | null;
  baselineOn: string | null;
  baselineMileage: number | null;
  soonDays: number;
  soonKm: number;
  snoozedUntil: string | null;
  /** Day the task was created, the last-resort starting point. */
  createdOn: string;
};

export type LastDone = {
  doneOn: string;
  mileage: number | null;
};

export type ReadingPoint = {
  readOn: string;
  mileage: number;
};

export type ScheduleInput = {
  task: ScheduleTask;
  /** The latest intervention covering the task, if any. */
  lastDone: LastDone | null;
  /** All readings of the equipment, in any order. */
  readings: readonly ReadingPoint[];
  inServiceOn: string | null;
  today: string;
};

/** A reading older than this makes a km due date uncertain. */
export const STALE_READING_DAYS = 60;
/** The pace is computed on the readings of the last 12 months... */
export const PACE_WINDOW_MONTHS = 12;
/** ...and needs two readings at least this many days apart. */
export const PACE_MIN_DAYS = 14;

function sortedReadings(readings: readonly ReadingPoint[]): ReadingPoint[] {
  return [...readings].sort((a, b) => (a.readOn === b.readOn ? a.mileage - b.mileage : a.readOn < b.readOn ? -1 : 1));
}

/** Average km per day over the last 12 months, or null when it cannot be estimated. */
export function computePace(readings: readonly ReadingPoint[], today: string): number | null {
  const since = addMonths(today, -PACE_WINDOW_MONTHS);
  const recent = sortedReadings(readings).filter((r) => r.readOn >= since && r.readOn <= today);
  const first = recent[0];
  const last = recent.at(-1);
  if (!first || !last) {
    return null;
  }
  const days = daysBetween(first.readOn, last.readOn);
  if (days < PACE_MIN_DAYS) {
    return null;
  }
  const pace = (last.mileage - first.mileage) / days;
  return pace > 0 ? pace : null;
}

/** Date at which a mileage should be reached, at the given pace. */
export function estimateDate(last: ReadingPoint, targetMileage: number, pace: number): string {
  return addDays(last.readOn, Math.ceil((targetMileage - last.mileage) / pace));
}

/** Mileage on a given day: the latest reading on or before it. */
function mileageOn(readings: ReadingPoint[], date: string): number | null {
  let result: number | null = null;
  for (const reading of readings) {
    if (reading.readOn <= date) {
      result = reading.mileage;
    }
  }
  return result;
}

function minDate(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  return a < b ? a : b;
}

export function dueKey(dueOn: string | null, dueMileage: number | null): string {
  return `${dueOn ?? ''}|${dueMileage ?? ''}`;
}

export function isPeriodic(task: Pick<ScheduleTask, 'intervalMonths' | 'intervalKm'>): boolean {
  return task.intervalMonths !== null || task.intervalKm !== null;
}

export function computeSchedule(input: ScheduleInput): TaskSchedule {
  const { task, lastDone, today } = input;
  const readings = sortedReadings(input.readings);
  const lastReading = readings.at(-1) ?? null;
  const periodic = isPeriodic(task);

  // Starting point: last intervention, else the task's baseline, else the
  // service date (or task creation) with the first reading.
  let baselineOn: string;
  let baselineMileage: number | null;
  let baselineSource: TaskSchedule['baselineSource'];
  if (lastDone) {
    baselineSource = 'intervention';
    baselineOn = lastDone.doneOn;
    baselineMileage = lastDone.mileage ?? mileageOn(readings, lastDone.doneOn);
  } else if (task.baselineOn !== null || task.baselineMileage !== null) {
    baselineSource = 'baseline';
    baselineOn = task.baselineOn ?? input.inServiceOn ?? task.createdOn;
    baselineMileage = task.baselineMileage ?? readings[0]?.mileage ?? null;
  } else {
    baselineSource = 'default';
    baselineOn = input.inServiceOn ?? task.createdOn;
    baselineMileage = readings[0]?.mileage ?? null;
  }

  const completed = !periodic && lastDone !== null;
  let dueOn: string | null = null;
  let dueMileage: number | null = null;
  if (periodic) {
    dueOn = task.intervalMonths !== null ? addMonths(baselineOn, task.intervalMonths) : null;
    dueMileage = task.intervalKm !== null && baselineMileage !== null ? baselineMileage + task.intervalKm : null;
  } else if (!completed) {
    dueOn = task.dueOn;
    dueMileage = task.dueMileage;
  }

  const byKm = !completed && (periodic ? task.intervalKm !== null : task.dueMileage !== null);
  const pace = byKm ? computePace(readings, today) : null;
  const estimatedDueOn =
    dueMileage !== null && lastReading !== null && pace !== null ? estimateDate(lastReading, dueMileage, pace) : null;
  const remainingKm = dueMileage !== null && lastReading !== null ? dueMileage - lastReading.mileage : null;
  const uncertain =
    byKm &&
    (lastReading === null ||
      dueMileage === null ||
      daysBetween(lastReading.readOn, today) > STALE_READING_DAYS ||
      pace === null);

  const overdueByKm = remainingKm !== null && remainingKm <= 0;
  const overdueByDate = dueOn !== null && dueOn < today;
  const soonLimit = addDays(today, task.soonDays);
  const soon =
    (dueOn !== null && dueOn <= soonLimit) ||
    (estimatedDueOn !== null && estimatedDueOn <= soonLimit) ||
    (remainingKm !== null && remainingKm < task.soonKm);

  const snoozed = task.snoozedUntil !== null && task.snoozedUntil > today;
  let status: TaskStatus = 'ok';
  if (completed) {
    status = 'ok';
  } else if (overdueByKm) {
    // A snooze never hides a mileage already reached.
    status = 'overdue';
  } else if (snoozed) {
    status = 'ok';
  } else if (overdueByDate) {
    status = 'overdue';
  } else if (soon) {
    status = 'soon';
  }

  return {
    status,
    completed,
    dueOn,
    dueMileage,
    estimatedDueOn,
    nextDueOn: minDate(dueOn, estimatedDueOn),
    remainingKm,
    uncertain,
    snoozed: snoozed && !completed,
    baselineOn: completed ? null : baselineOn,
    baselineMileage: completed ? null : baselineMileage,
    baselineSource,
    dueKey: dueKey(dueOn, dueMileage),
  };
}

const STATUS_RANK: Record<TaskStatus, number> = { overdue: 0, soon: 1, ok: 2 };

/** Most urgent first: overdue, then soon, then the earliest date, then the fewest km left. */
export function compareUrgency(a: TaskSchedule, b: TaskSchedule): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (byStatus !== 0) return byStatus;
  if (a.nextDueOn !== b.nextDueOn) {
    if (a.nextDueOn === null) return 1;
    if (b.nextDueOn === null) return -1;
    return a.nextDueOn < b.nextDueOn ? -1 : 1;
  }
  if (a.remainingKm === b.remainingKm) return 0;
  if (a.remainingKm === null) return 1;
  if (b.remainingKm === null) return -1;
  return a.remainingKm - b.remainingKm;
}
