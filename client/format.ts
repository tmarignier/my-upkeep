export { formatCents, formatDate, formatDateShort, formatMileage, formatNumber } from '../shared/format.ts';

/** Parses "1 234,56" or "1234.5" euros into cents, or null. */
export function parseEuros(text: string): number | null {
  const normalized = text.replace(/[\s  €]/g, '').replace(',', '.');
  if (normalized === '' || !/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const [units = '0', decimals = ''] = normalized.split('.');
  return Number(units) * 100 + Number(decimals.padEnd(2, '0'));
}

/** Parses "75 000" into 75000, or null. */
export function parseInteger(text: string): number | null {
  const normalized = text.replace(/[\s  .]/g, '');
  return /^\d+$/.test(normalized) ? Number(normalized) : null;
}

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
