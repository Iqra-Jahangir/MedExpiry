export const FORECAST_WINDOW_DAYS = 30;

export interface StockForecast {
  windowDays: number;
  totalUsedLast30Days: number;
  /** Average doses/units used per day over the last 30 days (rounded to 2 decimals). */
  dailyUsage: number;
  /** Estimated whole days until stock runs out at the current pace, or null when there is no recent usage. */
  daysUntilRunOut: number | null;
  /** Projected ISO date (YYYY-MM-DD) when stock runs out, or null if not predictable. */
  runOutDate: string | null;
  /** True when the medicine is still in date but will expire before the remaining stock is used up. */
  willExpireBeforeUsed: boolean;
  /** Rough number of units likely left unused at expiry when willExpireBeforeUsed is true. */
  estimatedWasteUnits: number | null;
}

/**
 * Computes stock run-out and expire-before-used forecast from the last 30 days of usage.
 * Pure function so it is easy to unit-test with any seeded history.
 */
export function computeStockForecast(
  quantity: number,
  daysLeft: number,
  totalUsedLast30Days: number,
  today = new Date(),
  windowDays = FORECAST_WINDOW_DAYS,
): StockForecast {
  const used = Math.max(0, Number(totalUsedLast30Days) || 0);
  const rawDaily = windowDays > 0 ? used / windowDays : 0;
  const dailyUsage = rawDaily > 0 ? Number(rawDaily.toFixed(2)) : 0;

  if (quantity <= 0) {
    return {
      windowDays,
      totalUsedLast30Days: used,
      dailyUsage,
      daysUntilRunOut: 0,
      runOutDate: today.toISOString().slice(0, 10),
      willExpireBeforeUsed: false,
      estimatedWasteUnits: 0,
    };
  }

  if (rawDaily <= 0) {
    return {
      windowDays,
      totalUsedLast30Days: 0,
      dailyUsage: 0,
      daysUntilRunOut: null,
      runOutDate: null,
      willExpireBeforeUsed: false,
      estimatedWasteUnits: null,
    };
  }

  const daysUntilRunOut = Math.floor(quantity / rawDaily);
  const baseUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const runOutDate = new Date(baseUtc + daysUntilRunOut * 86400000).toISOString().slice(0, 10);
  const willExpireBeforeUsed = daysLeft >= 0 && daysUntilRunOut > daysLeft;
  const estimatedWasteUnits = willExpireBeforeUsed
    ? Math.max(0, Math.round(quantity - rawDaily * daysLeft))
    : 0;

  return {
    windowDays,
    totalUsedLast30Days: used,
    dailyUsage,
    daysUntilRunOut,
    runOutDate,
    willExpireBeforeUsed,
    estimatedWasteUnits,
  };
}
