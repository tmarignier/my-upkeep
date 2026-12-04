// French formatting, shared by the interface and the notifications.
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
