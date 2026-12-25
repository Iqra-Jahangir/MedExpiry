import { computeStockForecast } from '../src/common/stock-forecast';
import { AuditService } from '../src/audit/audit.service';
import { AuditAction } from '../src/common/enums';

describe('Stock forecasting (with seeded history)', () => {
  const today = new Date('2026-06-15T00:00:00Z');

  it('predicts run-out date when medicine will be used before expiry', () => {
    // Seeded history: 60 tablets used over last 30 days -> 2/day
    const f = computeStockForecast(20, 100, 60, today);
    expect(f.dailyUsage).toBe(2);
    expect(f.daysUntilRunOut).toBe(10);
    expect(f.runOutDate).toBe('2026-06-25');
    expect(f.willExpireBeforeUsed).toBe(false);
    expect(f.estimatedWasteUnits).toBe(0);
  });

  it('flags medicine that will expire before remaining stock is used up', () => {
    // Seeded history: 15 tablets used over last 30 days -> 0.5/day
    // 40 tablets left => ~80 days to finish, but expires in 20 days
    const f = computeStockForecast(40, 20, 15, today);
    expect(f.dailyUsage).toBe(0.5);
    expect(f.daysUntilRunOut).toBe(80);
    expect(f.runOutDate).toBe('2026-09-03');
    expect(f.willExpireBeforeUsed).toBe(true);
    expect(f.estimatedWasteUnits).toBe(30); // 40 - (0.5 * 20)
  });

  it('does not flag already-expired medicine as "will expire before used"', () => {
    const f = computeStockForecast(10, -5, 30, today);
    expect(f.dailyUsage).toBe(1);
    expect(f.daysUntilRunOut).toBe(10);
    expect(f.willExpireBeforeUsed).toBe(false);
    expect(f.estimatedWasteUnits).toBe(0);
  });

  it('returns null run-out forecast when there is no recent usage history', () => {
    const f = computeStockForecast(12, 60, 0, today);
    expect(f.dailyUsage).toBe(0);
    expect(f.daysUntilRunOut).toBeNull();
    expect(f.runOutDate).toBeNull();
    expect(f.willExpireBeforeUsed).toBe(false);
    expect(f.estimatedWasteUnits).toBeNull();
  });

  it('reports 0 days until run out when stock is already empty', () => {
    const f = computeStockForecast(0, 60, 30, today);
    expect(f.daysUntilRunOut).toBe(0);
    expect(f.runOutDate).toBe('2026-06-15');
    expect(f.willExpireBeforeUsed).toBe(false);
  });

  it('AuditService.usageTotalsLastDays sums seeded MEDICINE_USE logs per medicine', async () => {
    const seededLogs = [
      { entityId: 'med-a', action: AuditAction.MEDICINE_USE, details: { amount: 2 } },
      { entityId: 'med-a', action: AuditAction.MEDICINE_USE, details: { amount: 4 } },
      { entityId: 'med-b', action: AuditAction.MEDICINE_USE, details: { amount: 15 } },
      { entityId: null, action: AuditAction.MEDICINE_USE, details: { amount: 5 } },
    ];
    const qb: any = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(seededLogs),
    };
    const fakeRepo: any = { createQueryBuilder: () => qb };
    const svc = new AuditService(fakeRepo);

    const totals = await svc.usageTotalsLastDays('hh-1', 30);
    expect(qb.where).toHaveBeenCalledWith(
      expect.stringContaining('a.action = :act'),
      expect.objectContaining({ h: 'hh-1', act: AuditAction.MEDICINE_USE }),
    );
    expect(totals.get('med-a')).toBe(6);
    expect(totals.get('med-b')).toBe(15);
    expect(totals.size).toBe(2);

    const forecastA = computeStockForecast(18, 90, totals.get('med-a') ?? 0, today);
    expect(forecastA.dailyUsage).toBe(0.2);
    expect(forecastA.daysUntilRunOut).toBe(90);
    expect(forecastA.willExpireBeforeUsed).toBe(false);

    const forecastB = computeStockForecast(60, 30, totals.get('med-b') ?? 0, today);
    expect(forecastB.dailyUsage).toBe(0.5);
    expect(forecastB.daysUntilRunOut).toBe(120);
    expect(forecastB.willExpireBeforeUsed).toBe(true);
    expect(forecastB.estimatedWasteUnits).toBe(45);
  });
});
