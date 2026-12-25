import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { AuditAction } from '../common/enums';
import { toView } from '../common/medicine-status';
import { computeStockForecast, FORECAST_WINDOW_DAYS } from '../common/stock-forecast';
import { Medicine } from '../medicines/medicine.entity';
import { RemindersService } from './reminders.service';

const iso = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Medicine) private meds: Repository<Medicine>,
    @InjectRepository(AuditLog) private audits: Repository<AuditLog>,
    private audit: AuditService,
    private reminders: RemindersService,
  ) {}

  async summary(user: AuthUser) {
    const lead = (await this.reminders.forHousehold(user.householdId)).expiryLeadDays;
    const items = (await this.meds.find({ where: { householdId: user.householdId }, relations: { category: true } })).map((m) => toView(m, lead));

    const byCat = new Map<string, number>();
    items.forEach((i) => byCat.set(i.category?.name ?? 'Uncategorised', (byCat.get(i.category?.name ?? 'Uncategorised') ?? 0) + 1));
    const byCategory = [...byCat].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

    // Expiry timeline: already expired, then the next 6 calendar months
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, k) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1));
      return { key: iso(d).slice(0, 7), label: d.toLocaleString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }), count: 0 };
    });
    let expired = 0, later = 0;
    for (const i of items) {
      if (i.isExpired) { expired++; continue; }
      const slot = months.find((m) => m.key === i.effectiveExpiryDate.slice(0, 7));
      slot ? slot.count++ : later++;
    }

    // Doses used per day over the last 14 days, from the activity log
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13));
    const uses = await this.audits.createQueryBuilder('a')
      .where('a.householdId = :h AND a.action = :act AND a.createdAt >= :since', { h: user.householdId, act: AuditAction.MEDICINE_USE, since }).getMany();
    const perDay = new Map<string, number>();
    uses.forEach((u) => perDay.set(iso(u.createdAt), (perDay.get(iso(u.createdAt)) ?? 0) + Number(u.details?.amount ?? 0)));
    const usage = Array.from({ length: 14 }, (_, k) => { const d = iso(new Date(since.getTime() + k * 86400000)); return { date: d, doses: perDay.get(d) ?? 0 }; });

    // Stock forecasting from the last 30 days of MEDICINE_USE audit logs
    const usage30 = await this.audit.usageTotalsLastDays(user.householdId, FORECAST_WINDOW_DAYS);
    const forecast = items
      .filter((i) => !i.isExpired && i.quantity > 0)
      .map((i) => ({
        id: i.id,
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        effectiveExpiryDate: i.effectiveExpiryDate,
        daysLeft: i.daysLeft,
        ...computeStockForecast(i.quantity, i.daysLeft, usage30.get(i.id) ?? 0, now),
      }))
      .filter((f) => f.dailyUsage > 0)
      .sort((a, b) => Number(b.willExpireBeforeUsed) - Number(a.willExpireBeforeUsed) || (a.daysUntilRunOut ?? 99999) - (b.daysUntilRunOut ?? 99999));

    const discarded = await this.audits.createQueryBuilder('a')
      .where('a.householdId = :h AND a.action = :act', { h: user.householdId, act: AuditAction.MEDICINE_DELETE }).getMany();
    return {
      totals: { medicines: items.length, expired, expiringSoon: items.filter((i) => i.isExpiring).length, low: items.filter((i) => i.isLow && !i.isExpired).length },
      byCategory,
      expiryTimeline: { expired, months, later },
      usage,
      forecast,
      forecastSummary: { trackedCount: forecast.length, expiringBeforeUsedCount: forecast.filter((f) => f.willExpireBeforeUsed).length },
      waste: { discardedExpired: discarded.filter((d) => d.details?.wasExpired).length, discardedInDate: discarded.filter((d) => !d.details?.wasExpired).length },
    };
  }
}
