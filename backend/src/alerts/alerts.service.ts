import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { AuthUser } from '../common/decorators';
import { NotificationType } from '../common/enums';
import { toView } from '../common/medicine-status';
import { Household } from '../households/household.entity';
import { Medicine } from '../medicines/medicine.entity';
import { DigestService } from './digest.service';
import { NewNotification, NotificationsService } from './notifications.service';
import { RemindersService } from './reminders.service';

const rank = (s: string) => ({ EXPIRED: 0, EXPIRING: 1, LOW: 2, GOOD: 3 } as Record<string, number>)[s];

@Injectable()
export class AlertsService {
  private log = new Logger('DailyCheck');
  constructor(
    @InjectRepository(Medicine) private meds: Repository<Medicine>,
    @InjectRepository(AuditLog) private audits: Repository<AuditLog>,
    @InjectRepository(Household) private households: Repository<Household>,
    @InjectDataSource() private ds: DataSource,
    private notifications: NotificationsService,
    private reminders: RemindersService,
    private digest: DigestService,
  ) {}

  private async views(householdId: string) {
    const lead = (await this.reminders.forHousehold(householdId)).expiryLeadDays;
    const rows = await this.meds.find({ where: { householdId }, relations: { category: true } });
    return { lead, items: rows.map((m) => toView(m, lead)) };
  }

  async dashboard(user: AuthUser) {
    const { lead, items } = await this.views(user.householdId);
    const needsAttention = items.filter((i) => i.status !== 'GOOD')
      .sort((a, b) => rank(a.status) - rank(b.status) || a.daysLeft - b.daysLeft).slice(0, 5);
    const recentActivity = await this.audits.find({ where: { householdId: user.householdId }, order: { createdAt: 'DESC' }, take: 6 });
    return {
      expiryLeadDays: lead,
      counts: {
        total: items.length, expired: items.filter((i) => i.isExpired).length,
        expiring: items.filter((i) => i.isExpiring).length, low: items.filter((i) => i.isLow && !i.isExpired).length,
        good: items.filter((i) => i.status === 'GOOD').length,
      },
      needsAttention,
      recentActivity: recentActivity.map((a) => ({ id: a.id, action: a.action, entityLabel: a.entityLabel, actorName: a.actorName, createdAt: a.createdAt })),
      unreadNotifications: await this.notifications.unreadCount(user),
    };
  }

  async list(user: AuthUser, type: 'expiring' | 'expired' | 'low') {
    const { items } = await this.views(user.householdId);
    if (type === 'expired') return items.filter((i) => i.isExpired).sort((a, b) => b.daysLeft - a.daysLeft);
    if (type === 'expiring') return items.filter((i) => i.isExpiring).sort((a, b) => a.daysLeft - b.daysLeft);
    return items.filter((i) => i.isLow && !i.isExpired).sort((a, b) => a.quantity - b.quantity);
  }

  /** Things to buy: expired medicines to replace, and ones running low to refill. */
  async shoppingList(user: AuthUser) {
    const { items } = await this.views(user.householdId);
    return items.filter((i) => i.isExpired || i.isLow)
      .sort((a, b) => Number(b.isExpired) - Number(a.isExpired) || a.name.localeCompare(b.name))
      .map((i) => ({ id: i.id, name: i.name, unit: i.unit, quantity: i.quantity, category: i.category?.name ?? null,
        reason: i.isExpired ? 'EXPIRED' : 'LOW', hint: i.isExpired ? `Expired ${Math.abs(i.daysLeft)} day(s) ago - replace and dispose of the old one safely` : `Only ${i.quantity} ${i.unit} left` }));
  }

  /** Creates notifications for everything that needs attention. Safe to run repeatedly (deduplicated). */
  async runCheck(householdId: string): Promise<{ created: number }> {
    const settings = await this.reminders.forHousehold(householdId);
    const { items } = await this.views(householdId);
    const todo: NewNotification[] = [];
    for (const m of items) {
      const openedNote = m.expiredDueToOpening ? ' (opened shelf life)' : '';
      if (m.isExpired) {
        todo.push({ type: NotificationType.EXPIRED, medicineId: m.id, dedupeKey: `EXPIRED:${m.id}:${m.effectiveExpiryDate}`,
          message: `${m.name} expired on ${m.effectiveExpiryDate}${openedNote}. Please dispose of it safely and replace it if needed.` });
      } else if (m.isExpiring) {
        todo.push({ type: NotificationType.EXPIRING, medicineId: m.id, dedupeKey: `EXPIRING:${m.id}:${m.effectiveExpiryDate}`,
          message: `${m.name} expires ${m.daysLeft === 0 ? 'today' : `in ${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'}`} (${m.effectiveExpiryDate}${openedNote}).` });
      }
      if (settings.refillAlertsOn && m.isLow && !m.isExpired) {
        todo.push({ type: NotificationType.LOW_STOCK, medicineId: m.id, dedupeKey: `LOW:${m.id}:${m.lastRefilledAt ? new Date(m.lastRefilledAt).getTime() : 0}`,
          message: `${m.name} is running low (${m.quantity} ${m.unit} left).` });
      }
    }
    const created = await this.ds.transaction((manager) => this.notifications.notifyHousehold(manager, householdId, todo));
    return { created };
  }

  /** Runs every morning at 07:00 server time for all households. */
  @Cron('0 7 * * *')
  async dailyJob() {
    const all = await this.households.find({ select: ['id'] });
    let total = 0, emails = 0;
    for (const h of all) {
      total += (await this.runCheck(h.id)).created;
      emails += await this.digest.sendForHousehold(h.id); // email each member their new alerts (no-op without SMTP)
    }
    this.log.log(`Daily check finished: ${total} new notification(s) for ${all.length} household(s), ${emails} reminder email(s) sent`);
  }
}
