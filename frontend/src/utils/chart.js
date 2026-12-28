/** Pure helpers for the dashboard charts (no DOM, so they are unit tested). */

/** Whole-number percentages that always add up to exactly 100 (largest-remainder method). */
export function percentages(values) {
  const total = values.reduce((s, v) => s + v, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((v) => (v / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((s, v) => s + v, 0);
  raw.map((r, i) => ({ i, rem: r - floors[i] })).sort((a, b) => b.rem - a.rem).forEach(({ i }) => { if (left > 0) { floors[i]++; left--; } });
  return floors;
}

/** Donut geometry: for each segment, where its arc starts and how long it is, plus the angle of its middle (for the % bubble). */
export function donutArcs(values, radius, gap = 6, strokeWidth = 22) {
  const C = 2 * Math.PI * radius;
  const total = values.reduce((s, v) => s + v, 0);
  let start = 0;
  return values.map((v) => {
    const arc = total > 0 ? (v / total) * C : 0;
    // round caps stick out by strokeWidth/2 at each end, so the dash is shortened to keep a visible gap
    const visible = Math.max(0.01, arc - gap - strokeWidth);
    const seg = { value: v, arc, dash: `${visible} ${C - visible}`, offset: -(start + gap / 2 + strokeWidth / 2), midAngle: -90 + ((start + arc / 2) / C) * 360, show: v > 0 && arc > strokeWidth + gap };
    start += arc;
    return seg;
  });
}

/** Heights (18-100) for the tiny bar glyph on a stat card, scaled to the largest value. */
export function barHeights(values, n = 6) {
  const v = values.slice(0, n);
  while (v.length < n) v.push(0);
  const max = Math.max(...v);
  return v.map((x) => (max <= 0 ? 18 : Math.round(18 + (x / max) * 82)));
}

/** A 5-step meter: how many of the 5 bars are "on" for a share (0-1) of the cabinet. 0 = none, anything above 0 = at least 1. */
export function meterOn(share) {
  if (!(share > 0)) return 0;
  return Math.min(5, Math.max(1, Math.round(share * 5)));
}

/** "Mon" etc. from a YYYY-MM-DD date without time-zone surprises. */
export function weekdayShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
}
export function dayMonth(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** A "nice" top value for a chart axis. Always divisible by 4 so the four tick labels are whole numbers (4, 8, 12, 16, 20, 40...). */
export function niceMax(n) {
  if (n <= 4) return 4;
  const steps = [8, 12, 16, 20, 40, 60, 80, 100, 120, 200, 400, 800, 1200];
  return steps.find((s) => s >= n) ?? Math.ceil(n / 400) * 400;
}
