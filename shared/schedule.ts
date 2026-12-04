export const TASK_STATUSES = ['overdue', 'soon', 'ok'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export type BaselineSource = 'intervention' | 'baseline' | 'default';

/** Due date and status of a maintenance task, computed by server/schedule.ts. */
export type TaskSchedule = {
  status: TaskStatus;
  /** One-off task already covered by an intervention: nothing left to do. */
  completed: boolean;
  /** Due date by months, or the one-off date. */
  dueOn: string | null;
  /** Due mileage by km, or the one-off mileage. */
  dueMileage: number | null;
  /** Date at which dueMileage should be reached, from the average pace. */
  estimatedDueOn: string | null;
  /** The earliest of dueOn and estimatedDueOn: the date that counts. */
  nextDueOn: string | null;
  /** Kilometres left before dueMileage, negative when passed. */
  remainingKm: number | null;
  /** The km due date relies on an old reading, or the pace cannot be estimated. */
  uncertain: boolean;
  /** A snooze currently hides the task. */
  snoozed: boolean;
  baselineOn: string | null;
  baselineMileage: number | null;
  baselineSource: BaselineSource;
  /** Identifies this precise due date, to notify it only once. */
  dueKey: string;
};
