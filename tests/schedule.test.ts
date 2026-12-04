import { describe, expect, it } from 'vitest';
import { compareUrgency, computePace, computeSchedule, type ScheduleInput, type ScheduleTask } from '../server/schedule.ts';

const TODAY = '2026-12-04';

function task(overrides: Partial<ScheduleTask> = {}): ScheduleTask {
  return {
    intervalMonths: null,
    intervalKm: null,
    dueOn: null,
    dueMileage: null,
    baselineOn: null,
    baselineMileage: null,
    soonDays: 30,
    soonKm: 1000,
    snoozedUntil: null,
    createdOn: '2026-01-01',
    ...overrides,
  };
}

function schedule(overrides: Partial<ScheduleInput> & { task: ScheduleTask }) {
  return computeSchedule({ lastDone: null, readings: [], inServiceOn: null, today: TODAY, ...overrides });
}

// 1,000 km per month: 30 days apart.
const READINGS = [
  { readOn: '2026-10-05', mileage: 78000 },
  { readOn: '2026-11-04', mileage: 79000 },
  { readOn: '2026-12-04', mileage: 80000 },
];

describe('baseline', () => {
  it('starts from the last intervention covering the task', () => {
    const result = schedule({ task: task({ intervalMonths: 12, baselineOn: '2020-01-01' }), lastDone: { doneOn: '2026-03-12', mileage: 70000 } });
    expect(result).toMatchObject({ baselineSource: 'intervention', baselineOn: '2026-03-12', dueOn: '2027-03-12' });
  });

  it('uses the reading of that day when the intervention has no mileage', () => {
    const result = schedule({ task: task({ intervalKm: 15000 }), lastDone: { doneOn: '2026-11-10', mileage: null }, readings: READINGS });
    expect(result.dueMileage).toBe(79000 + 15000);
  });

  it('starts from the task baseline when it was never done', () => {
    const result = schedule({ task: task({ intervalMonths: 24, intervalKm: 30000, baselineOn: '2025-06-01', baselineMileage: 60000 }), readings: READINGS });
    expect(result).toMatchObject({ baselineSource: 'baseline', dueOn: '2027-06-01', dueMileage: 90000 });
  });

  it('defaults to the service date and the first reading', () => {
    const result = schedule({ task: task({ intervalMonths: 12, intervalKm: 15000 }), readings: READINGS, inServiceOn: '2026-02-01' });
    expect(result).toMatchObject({ baselineSource: 'default', baselineOn: '2026-02-01', dueOn: '2027-02-01', dueMileage: 93000 });
  });

  it('defaults to the creation of the task without service date', () => {
    expect(schedule({ task: task({ intervalMonths: 12 }) }).dueOn).toBe('2027-01-01');
  });
});

describe('due by date', () => {
  it('adds the interval in months', () => {
    const result = schedule({ task: task({ intervalMonths: 12 }), lastDone: { doneOn: '2026-03-12', mileage: null } });
    expect(result).toMatchObject({ dueOn: '2027-03-12', nextDueOn: '2027-03-12', status: 'ok', dueMileage: null, uncertain: false });
  });

  it('keeps the end of the month', () => {
    const result = schedule({ task: task({ intervalMonths: 1 }), lastDone: { doneOn: '2026-10-31', mileage: null } });
    expect(result.dueOn).toBe('2026-11-30');
    expect(result.status).toBe('overdue');
  });
});

describe('due by mileage', () => {
  it('adds the interval in km and estimates the date from the pace', () => {
    const result = schedule({ task: task({ intervalKm: 15000 }), lastDone: { doneOn: '2026-10-05', mileage: 78000 }, readings: READINGS });
    expect(result.dueMileage).toBe(93000);
    expect(result.remainingKm).toBe(13000);
    // 13,000 km at 1,000 km per 60 days... 2,000 km in 60 days: 33.33 km/day, 390 days.
    expect(result.estimatedDueOn).toBe('2027-12-29');
    expect(result.nextDueOn).toBe('2027-12-29');
    expect(result.uncertain).toBe(false);
  });

  it('computes the pace on the readings of the last 12 months', () => {
    const readings = [{ readOn: '2024-01-01', mileage: 10000 }, ...READINGS];
    expect(computePace(readings, TODAY)).toBeCloseTo(2000 / 60);
  });

  it('cannot estimate the pace with readings less than 14 days apart', () => {
    const readings = [
      { readOn: '2026-11-25', mileage: 79500 },
      { readOn: '2026-12-04', mileage: 80000 },
    ];
    expect(computePace(readings, TODAY)).toBeNull();
    const result = schedule({ task: task({ intervalKm: 15000 }), readings });
    expect(result).toMatchObject({ estimatedDueOn: null, uncertain: true, dueMileage: 94500 });
  });

  it('cannot estimate the pace with a single reading', () => {
    expect(computePace([{ readOn: '2026-12-01', mileage: 1 }], TODAY)).toBeNull();
  });

  it('is uncertain when the last reading is more than 60 days old', () => {
    const readings = [
      { readOn: '2026-08-01', mileage: 70000 },
      { readOn: '2026-09-01', mileage: 71000 },
    ];
    const result = schedule({ task: task({ intervalKm: 15000 }), readings });
    expect(result.uncertain).toBe(true);
    expect(result.estimatedDueOn).not.toBeNull();
  });

  it('is uncertain without any reading', () => {
    const result = schedule({ task: task({ intervalKm: 15000 }) });
    expect(result).toMatchObject({ dueMileage: null, uncertain: true, status: 'ok' });
  });

  it('is overdue once the last reading reaches the due mileage', () => {
    const result = schedule({ task: task({ intervalKm: 2000 }), lastDone: { doneOn: '2026-10-05', mileage: 78000 }, readings: READINGS });
    expect(result).toMatchObject({ remainingKm: 0, status: 'overdue' });
  });

  it('is soon when fewer than soon_km remain', () => {
    const result = schedule({ task: task({ intervalKm: 2500, soonKm: 1000 }), lastDone: { doneOn: '2026-10-05', mileage: 78000 }, readings: READINGS });
    expect(result).toMatchObject({ remainingKm: 500, status: 'soon' });
  });
});

describe('first of the two', () => {
  it('keeps the earliest of the date and the estimated date', () => {
    const byDate = schedule({ task: task({ intervalMonths: 12, intervalKm: 50000 }), lastDone: { doneOn: '2026-10-05', mileage: 78000 }, readings: READINGS });
    expect(byDate).toMatchObject({ dueOn: '2027-10-05', dueMileage: 128000, nextDueOn: '2027-10-05' });
    const byKm = schedule({ task: task({ intervalMonths: 24, intervalKm: 10000 }), lastDone: { doneOn: '2026-10-05', mileage: 78000 }, readings: READINGS });
    expect(byKm.nextDueOn).toBe(byKm.estimatedDueOn);
    expect(byKm.nextDueOn! < byKm.dueOn!).toBe(true);
  });

  it('is overdue when either is passed', () => {
    const result = schedule({ task: task({ intervalMonths: 12, intervalKm: 50000 }), lastDone: { doneOn: '2025-11-01', mileage: 78000 }, readings: READINGS });
    expect(result.status).toBe('overdue');
  });
});

describe('one-off task', () => {
  it('is due at its date or mileage, the first of the two', () => {
    const result = schedule({ task: task({ dueOn: '2027-06-01', dueMileage: 120000 }), readings: READINGS });
    expect(result).toMatchObject({ dueOn: '2027-06-01', dueMileage: 120000, remainingKm: 40000, completed: false, nextDueOn: '2027-06-01' });
  });

  it('is soon when its date is less than soon_days away', () => {
    expect(schedule({ task: task({ dueOn: '2026-12-20' }) }).status).toBe('soon');
    expect(schedule({ task: task({ dueOn: '2027-01-03' }) }).status).toBe('soon');
    expect(schedule({ task: task({ dueOn: '2027-01-04' }) }).status).toBe('ok');
  });

  it('is not overdue on its due day, but the day after', () => {
    expect(schedule({ task: task({ dueOn: TODAY }) }).status).toBe('soon');
    expect(schedule({ task: task({ dueOn: '2026-12-03' }) }).status).toBe('overdue');
  });

  it('is completed once covered by an intervention', () => {
    const result = schedule({ task: task({ dueMileage: 79000 }), lastDone: { doneOn: '2026-11-05', mileage: 79010 }, readings: READINGS });
    expect(result).toMatchObject({ completed: true, status: 'ok', dueOn: null, dueMileage: null, nextDueOn: null, uncertain: false });
  });
});

describe('snooze', () => {
  it('turns soon into ok until the chosen date', () => {
    const snoozed = schedule({ task: task({ dueOn: '2026-12-20', snoozedUntil: '2027-01-01' }) });
    expect(snoozed).toMatchObject({ status: 'ok', snoozed: true });
    const expired = schedule({ task: task({ dueOn: '2026-12-20', snoozedUntil: TODAY }) });
    expect(expired).toMatchObject({ status: 'soon', snoozed: false });
  });

  it('postpones a passed date', () => {
    expect(schedule({ task: task({ dueOn: '2026-12-01', snoozedUntil: '2027-01-01' }) }).status).toBe('ok');
  });

  it('never hides a mileage already reached', () => {
    const result = schedule({ task: task({ dueMileage: 79000, snoozedUntil: '2027-01-01' }), readings: READINGS });
    expect(result.status).toBe('overdue');
  });
});

describe('due key', () => {
  it('changes when an intervention moves the due date', () => {
    const before = schedule({ task: task({ intervalMonths: 12, intervalKm: 15000 }), lastDone: { doneOn: '2025-12-01', mileage: 70000 }, readings: READINGS });
    const after = schedule({ task: task({ intervalMonths: 12, intervalKm: 15000 }), lastDone: { doneOn: '2026-12-01', mileage: 80000 }, readings: READINGS });
    expect(before.dueKey).toBe('2026-12-01|85000');
    expect(after.dueKey).toBe('2027-12-01|95000');
  });
});

describe('compareUrgency', () => {
  it('sorts overdue, then soon, then by date, then by km left', () => {
    const items = [
      schedule({ task: task({ dueOn: '2027-06-01' }) }),
      schedule({ task: task({ dueOn: '2026-12-20' }) }),
      schedule({ task: task({ dueOn: '2026-12-01' }) }),
      schedule({ task: task({ dueOn: '2026-12-10' }) }),
    ];
    expect(items.sort(compareUrgency).map((s) => s.dueOn)).toEqual(['2026-12-01', '2026-12-10', '2026-12-20', '2027-06-01']);
  });
});
