import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, isIsoDate, toLocalIsoDate } from '../shared/dates.ts';

describe('dates', () => {
  it('validates real calendar days', () => {
    expect(isIsoDate('2024-02-29')).toBe(true);
    expect(isIsoDate('2023-02-29')).toBe(false);
    expect(isIsoDate('2023-2-1')).toBe(false);
  });

  it('adds months, keeping the day or using the last day of the month', () => {
    expect(addMonths('2026-03-12', 12)).toBe('2027-03-12');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-08-31', 3)).toBe('2026-11-30');
    expect(addMonths('2026-12-04', -12)).toBe('2025-12-04');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('counts and adds days across months and leap years', () => {
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2026-12-04', '2026-11-04')).toBe(-30);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('gives the local day of an instant', () => {
    expect(toLocalIsoDate(new Date(2026, 11, 4, 23, 59))).toBe('2026-12-04');
  });
});
