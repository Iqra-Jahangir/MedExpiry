import { addDaysIso, computeEffectiveExpiry, computeStatus, toView } from '../src/common/medicine-status';

describe('Effective expiry rule (opened-on date & shelf life after opening)', () => {
  const today = new Date('2026-06-15T00:00:00Z');

  it('adds calendar days in UTC accurately across month and year boundaries', () => {
    expect(addDaysIso('2026-01-20', 28)).toBe('2026-02-17');
    expect(addDaysIso('2026-12-20', 20)).toBe('2027-01-09');
  });

  it('uses the printed expiry date when the medicine has not been opened', () => {
    const r = computeEffectiveExpiry({ expiryDate: '2027-06-01', openedOn: null, useWithinDays: 28 });
    expect(r).toEqual({ effectiveExpiryDate: '2027-06-01', openedExpiryDate: null, expiredDueToOpening: false });
  });

  it('uses the printed expiry date when openedOn is set without useWithinDays', () => {
    const r = computeEffectiveExpiry({ expiryDate: '2027-06-01', openedOn: '2026-06-01', useWithinDays: null });
    expect(r).toEqual({ effectiveExpiryDate: '2027-06-01', openedExpiryDate: null, expiredDueToOpening: false });
  });

  it('uses openedOn + useWithinDays when it is earlier than the printed expiry date', () => {
    const r = computeEffectiveExpiry({ expiryDate: '2027-12-31', openedOn: '2026-06-01', useWithinDays: 28 });
    expect(r).toEqual({ effectiveExpiryDate: '2026-06-29', openedExpiryDate: '2026-06-29', expiredDueToOpening: true });
  });

  it('keeps the printed expiry date when it is earlier than openedOn + useWithinDays', () => {
    const r = computeEffectiveExpiry({ expiryDate: '2026-06-20', openedOn: '2026-06-01', useWithinDays: 90 });
    expect(r).toEqual({ effectiveExpiryDate: '2026-06-20', openedExpiryDate: '2026-08-30', expiredDueToOpening: false });
  });

  it('marks a medicine EXPIRED when opened shelf life has passed even if printed date is far away', () => {
    const s = computeStatus({ quantity: 1, lowStockThreshold: 1, expiryDate: '2028-01-01', openedOn: '2026-05-01', useWithinDays: 28 }, 30, today);
    expect(s.effectiveExpiryDate).toBe('2026-05-29');
    expect(s.expiredDueToOpening).toBe(true);
    expect(s.daysLeft).toBe(-17);
    expect(s.isExpired).toBe(true);
    expect(s.isExpiring).toBe(false);
    expect(s.status).toBe('EXPIRED');
  });

  it('marks a medicine EXPIRING when opened shelf life falls inside the reminder window', () => {
    const view = toView({ id: '1', quantity: 10, lowStockThreshold: 2, expiryDate: '2028-01-01', openedOn: '2026-06-01', useWithinDays: 28 }, 30, today);
    expect(view.effectiveExpiryDate).toBe('2026-06-29');
    expect(view.daysLeft).toBe(14);
    expect(view.isExpiring).toBe(true);
    expect(view.isExpired).toBe(false);
    expect(view.status).toBe('EXPIRING');
  });

  it('keeps status GOOD or LOW when both printed date and opened shelf life are beyond lead days', () => {
    const s = computeStatus({ quantity: 2, lowStockThreshold: 5, expiryDate: '2028-01-01', openedOn: '2026-06-10', useWithinDays: 90 }, 30, today);
    expect(s.effectiveExpiryDate).toBe('2026-09-08');
    expect(s.daysLeft).toBe(85);
    expect(s.isLow).toBe(true);
    expect(s.status).toBe('LOW');
  });
});
