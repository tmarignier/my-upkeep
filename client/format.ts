const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const euroFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const longDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function utcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

export function formatMileage(km: number): string {
  return `${numberFormat.format(km)} km`;
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** "12 mars 2027". */
export function formatDate(isoDate: string): string {
  return longDate.format(utcDate(isoDate));
}

/** "12 mars" in the current year, "12 mars 2027" otherwise. */
export function formatDateShort(isoDate: string, today: string): string {
  return isoDate.slice(0, 4) === today.slice(0, 4) ? shortDate.format(utcDate(isoDate)) : formatDate(isoDate);
}

export function formatCents(cents: number): string {
  return euroFormat.format(cents / 100);
}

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
