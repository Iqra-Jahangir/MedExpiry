import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { AuditAction } from '../common/enums';
import { ReminderSetting } from './reminder-setting.entity';

@Injectable()
export class RemindersService {
  constructor(@InjectRepository(ReminderSetting) private repo: Repository<ReminderSetting>, @InjectDataSource() private ds: DataSource, private audit: AuditService) {}

  async forHousehold(householdId: string, manager?: EntityManager) {
    const r = manager ? manager.getRepository(ReminderSetting) : this.repo;
    const s = await r.findOne({ where: { householdId } });
    return s ?? r.create({ householdId, expiryLeadDays: 30, refillAlertsOn: true });
  }

  async get(user: AuthUser) {
    const s = await this.forHousehold(user.householdId);
    return { expiryLeadDays: s.expiryLeadDays, refillAlertsOn: s.refillAlertsOn };
  }

  update(user: AuthUser, dto: { expiryLeadDays: number; refillAlertsOn: boolean }) {
    return this.ds.transaction(async (m) => {
      const s = await this.forHousehold(user.householdId, m);
      const before = { expiryLeadDays: s.expiryLeadDays, refillAlertsOn: s.refillAlertsOn };
      s.expiryLeadDays = dto.expiryLeadDays;
      s.refillAlertsOn = dto.refillAlertsOn;
      await m.save(ReminderSetting, s);
      await this.audit.log(m, user, AuditAction.REMINDER_UPDATE, { type: 'ReminderSetting', id: s.id, label: 'Reminder settings' }, { from: before, to: dto });
      return dto;
    });
  }
}
