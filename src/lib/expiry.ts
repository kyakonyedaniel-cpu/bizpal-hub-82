export type ExpiryStatus = 'expired' | 'soon' | 'ok';

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (d: Date) => {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

/** Whole days from today until the expiry date (negative when already expired). */
export function daysUntilExpiry(expiryDate: string | null | undefined, today: Date = new Date()): number | null {
  if (!expiryDate) return null;
  const expiry = new Date(`${expiryDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return null;
  return Math.round((expiry.getTime() - startOfDay(today).getTime()) / DAY_MS);
}

/** expired = past the date, soon = within 30 days, ok = later. Null when no date. */
export function expiryStatus(expiryDate: string | null | undefined, today: Date = new Date()): ExpiryStatus | null {
  const days = daysUntilExpiry(expiryDate, today);
  if (days === null) return null;
  if (days < 0) return 'expired';
  if (days <= 30) return 'soon';
  return 'ok';
}

export const EXPIRY_SOON_DAYS = 30;
