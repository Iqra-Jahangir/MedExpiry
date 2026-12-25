import { describe, expect, it } from 'vitest';
import { computeEffectiveExpiry, daysText, isRealDate, errorMessage } from './format';

describe('format helpers', () => {
  it('describes days left in plain language', () => {
    expect(daysText(-1)).toBe('Expired 1 day ago');
    expect(daysText(0)).toBe('Expires today');
    expect(daysText(12)).toBe('Expires in 12 days');
    expect(daysText(400)).toBe('Expires in 13 months');
  });
  it('validates real calendar dates', () => {
    expect(isRealDate('2026-02-28')).toBe(true);
    expect(isRealDate('2026-02-31')).toBe(false);
    expect(isRealDate('28/02/2026')).toBe(false);
  });
  it('shows server field errors and a network fallback', () => {
    expect(errorMessage({ response: { data: { message: 'Check fields.', errors: ['a', 'b'] } } })).toBe('Check fields. a. b.');
    expect(errorMessage({})).toMatch(/Cannot reach the server/);
  });
  it('computes effective expiry from opened date and shelf life', () => {
    expect(computeEffectiveExpiry('2027-12-31', '2026-06-01', '28')).toEqual({
      effectiveExpiryDate: '2026-06-29',
      openedExpiryDate: '2026-06-29',
      expiredDueToOpening: true,
    });
    expect(computeEffectiveExpiry('2026-06-15', '2026-06-01', '90').expiredDueToOpening).toBe(false);
    expect(computeEffectiveExpiry('2027-12-31', '', '28').effectiveExpiryDate).toBe('2027-12-31');
  });
});
