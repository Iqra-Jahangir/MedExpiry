export type MedStatus = 'EXPIRED' | 'EXPIRING' | 'LOW' | 'GOOD';

/** Whole days from today (UTC) until a YYYY-MM-DD date. Negative = already past. */
export function daysUntil(dateStr: string, today = new Date()): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const exp = Date.UTC(y, m - 1, d);
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((exp - t) / 86400000);
}

/** Adds whole days to a YYYY-MM-DD date in UTC and returns YYYY-MM-DD. */
export function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export interface MedicineLike {
  quantity: number;
  lowStockThreshold: number;
  expiryDate: string;
  openedOn?: string | null;
  useWithinDays?: number | null;
}

/**
 * Effective expiry is the earlier of the printed expiry date and (openedOn + useWithinDays).
 * Syrups, eye drops and creams often expire weeks after opening, long before the printed date.
 */
export function computeEffectiveExpiry(m: Pick<MedicineLike, 'expiryDate' | 'openedOn' | 'useWithinDays'>) {
  const openedExpiryDate =
    m.openedOn && m.useWithinDays != null && m.useWithinDays > 0
      ? addDaysIso(m.openedOn, m.useWithinDays)
      : null;
  const expiredDueToOpening = !!(openedExpiryDate && openedExpiryDate < m.expiryDate);
  const effectiveExpiryDate = expiredDueToOpening ? openedExpiryDate! : m.expiryDate;
  return { effectiveExpiryDate, openedExpiryDate, expiredDueToOpening };
}

/** Status is derived, never stored, so it can not go stale. */
export function computeStatus(m: MedicineLike, leadDays: number, today = new Date()) {
  const { effectiveExpiryDate, openedExpiryDate, expiredDueToOpening } = computeEffectiveExpiry(m);
  const daysLeft = daysUntil(effectiveExpiryDate, today);
  const isExpired = daysLeft < 0;
  const isExpiring = !isExpired && daysLeft <= leadDays;
  const isLow = m.quantity <= m.lowStockThreshold;
  const status: MedStatus = isExpired ? 'EXPIRED' : isExpiring ? 'EXPIRING' : isLow ? 'LOW' : 'GOOD';
  return { effectiveExpiryDate, openedExpiryDate, expiredDueToOpening, daysLeft, isExpired, isExpiring, isLow, status };
}

export function toView<T extends MedicineLike>(m: T, leadDays: number, today = new Date()) {
  return { ...m, ...computeStatus(m, leadDays, today) };
}
