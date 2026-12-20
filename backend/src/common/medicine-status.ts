export type MedStatus = 'EXPIRED' | 'EXPIRING' | 'LOW' | 'GOOD';

/** Whole days from today (UTC) until a YYYY-MM-DD date. Negative = already past. */
export function daysUntil(dateStr: string, today = new Date()): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const exp = Date.UTC(y, m - 1, d);
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((exp - t) / 86400000);
}

export interface MedicineLike {
  quantity: number;
  lowStockThreshold: number;
  expiryDate: string;
}

/** Status is derived, never stored, so it can not go stale. */
export function computeStatus(m: MedicineLike, leadDays: number) {
  const daysLeft = daysUntil(m.expiryDate);
  const isExpired = daysLeft < 0;
  const isExpiring = !isExpired && daysLeft <= leadDays;
  const isLow = m.quantity <= m.lowStockThreshold;
  const status: MedStatus = isExpired ? 'EXPIRED' : isExpiring ? 'EXPIRING' : isLow ? 'LOW' : 'GOOD';
  return { daysLeft, isExpired, isExpiring, isLow, status };
}

export function toView<T extends MedicineLike>(m: T, leadDays: number) {
  return { ...m, ...computeStatus(m, leadDays) };
}
