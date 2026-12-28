import { describe, expect, it } from 'vitest';
import { barHeights, donutArcs, meterOn, niceMax, percentages, weekdayShort } from './chart';
import { ageGroupOf, ageLabel, initials } from './person';

describe('chart helpers', () => {
  it('percentages always add up to 100', () => {
    expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentages([5, 0, 0, 0])).toEqual([100, 0, 0, 0]);
    expect(percentages([0, 0])).toEqual([0, 0]);
    for (const v of [[3, 7, 11, 2], [1, 2], [13, 13, 13, 1]]) expect(percentages(v).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('donut arcs cover the ring in order and skip empty or tiny segments', () => {
    const arcs = donutArcs([6, 2, 0, 1], 80);
    expect(arcs.map((a) => a.show)).toEqual([true, true, false, true]);
    expect(arcs[0].midAngle).toBeLessThan(arcs[1].midAngle);
    expect(arcs[0].midAngle).toBeGreaterThan(-90);
    expect(donutArcs([0, 0], 80).every((a) => !a.show)).toBe(true);
  });
  it('bar heights are scaled to the biggest value, with a visible minimum', () => {
    expect(barHeights([0, 5, 10])).toEqual([18, 59, 100, 18, 18, 18]);
    expect(barHeights([])).toEqual([18, 18, 18, 18, 18, 18]);
  });
  it('meter shows at least one bar for any non-zero share', () => {
    expect([0, 0.01, 0.2, 0.5, 1].map(meterOn)).toEqual([0, 1, 1, 3, 5]);
  });
  it('nice axis maximum', () => { expect([0, 3, 6, 11, 120, 5000].map(niceMax)).toEqual([4, 4, 8, 12, 120, 5200]);
    for (const n of [1, 9, 33, 150, 999]) expect(niceMax(n) % 4).toBe(0); });
  it('weekday ignores the viewer time zone', () => { expect(weekdayShort('2027-06-01')).toBe('Tue'); });
});

describe('family member helpers', () => {
  it('age groups', () => {
    expect([0, 6, 12, 13, 17, 18, 64, 65, 90].map(ageGroupOf)).toEqual(['child', 'child', 'child', 'teen', 'teen', 'adult', 'adult', 'senior', 'senior']);
    expect(ageGroupOf(null)).toBeNull();
  });
  it('initials and age text', () => {
    expect(initials('Zainab')).toBe('Z');
    expect(initials('  Dada  Jan ')).toBe('DJ');
    expect(initials('')).toBe('?');
    expect(ageLabel(1)).toBe('1 year old');
    expect(ageLabel(74)).toBe('74 years old');
    expect(ageLabel(null)).toBe('Age not set');
  });
});
