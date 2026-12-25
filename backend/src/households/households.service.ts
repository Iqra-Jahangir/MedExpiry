import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ReminderSetting } from '../alerts/reminder-setting.entity';
import { Category } from '../categories/category.entity';
import { AuthUser } from '../common/decorators';
import { AuditAction, Role } from '../common/enums';
import { AuditService } from '../audit/audit.service';
import { User } from '../users/user.entity';
import { Household } from './household.entity';

export const DEFAULT_CATEGORIES = ['Pain relief', 'Cold & flu', 'Allergy', 'First aid', 'Vitamins', 'Prescription', 'Other'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid mix-ups when reading aloud

@Injectable()
export class HouseholdsService {
  constructor(
    @InjectRepository(Household) private households: Repository<Household>,
    @InjectRepository(User) private users: Repository<User>,
    @InjectDataSource() private ds: DataSource,
    private audit: AuditService,
  ) {}

  private async uniqueCode(manager: EntityManager) {
    for (let i = 0; i < 10; i++) {
      const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
      if (!(await manager.exists(Household, { where: { inviteCode: code } }))) return code;
    }
    throw new ConflictException('Could not create an invite code, please retry');
  }

  /** Creates the household plus its starter categories and default reminder settings. */
  async createWithDefaults(manager: EntityManager, name: string) {
    const household = await manager.save(Household, manager.create(Household, { name, inviteCode: await this.uniqueCode(manager) }));
    await manager.insert(Category, DEFAULT_CATEGORIES.map((n) => ({ name: n, householdId: household.id })));
    await manager.insert(ReminderSetting, { householdId: household.id });
    return household;
  }

  async me(user: AuthUser) {
    const h = await this.households.findOne({ where: { id: user.householdId } });
    if (!h) throw new NotFoundException('Household not found');
    const memberCount = await this.users.count({ where: { householdId: h.id } });
    return { id: h.id, name: h.name, createdAt: h.createdAt, memberCount, inviteCode: user.role === Role.ADMIN ? h.inviteCode : undefined };
  }

  async rename(user: AuthUser, name: string) {
    return this.ds.transaction(async (m) => {
      const h = await m.findOneByOrFail(Household, { id: user.householdId });
      const from = h.name;
      h.name = name;
      await m.save(h);
      await this.audit.log(m, user, AuditAction.HOUSEHOLD_UPDATE, { type: 'Household', id: h.id, label: name }, { name: { from, to: name } });
      return { id: h.id, name: h.name };
    });
  }

  members(user: AuthUser) {
    return this.users.find({ where: { householdId: user.householdId }, order: { createdAt: 'ASC' }, select: ['id', 'name', 'email', 'role', 'allergies', 'createdAt'] });
  }

  private async findMember(m: EntityManager, user: AuthUser, id: string) {
    const target = await m.findOne(User, { where: { id, householdId: user.householdId } });
    if (!target) throw new NotFoundException('Member not found in your household');
    return target;
  }

  removeMember(user: AuthUser, id: string) {
    if (id === user.id) throw new BadRequestException('You cannot remove yourself. Ask another admin, or transfer admin rights first.');
    return this.ds.transaction(async (m) => {
      const target = await this.findMember(m, user, id);
      await m.delete(User, { id });
      await this.audit.log(m, user, AuditAction.MEMBER_REMOVE, { type: 'User', id, label: target.name }, { email: target.email });
      return { removed: true };
    });
  }

  changeRole(user: AuthUser, id: string, role: Role) {
    return this.ds.transaction(async (m) => {
      const target = await this.findMember(m, user, id);
      if (target.role === role) return { id, role };
      if (target.role === Role.ADMIN && role === Role.MEMBER) {
        const admins = await m.count(User, { where: { householdId: user.householdId, role: Role.ADMIN } });
        if (admins <= 1) throw new BadRequestException('A household needs at least one admin');
      }
      const from = target.role;
      target.role = role;
      await m.save(target);
      await this.audit.log(m, user, AuditAction.MEMBER_ROLE_CHANGE, { type: 'User', id, label: target.name }, { role: { from, to: role } });
      return { id, role };
    });
  }

  regenerateInvite(user: AuthUser) {
    return this.ds.transaction(async (m) => {
      const h = await m.findOneByOrFail(Household, { id: user.householdId });
      h.inviteCode = await this.uniqueCode(m);
      await m.save(h);
      await this.audit.log(m, user, AuditAction.INVITE_REGENERATE, { type: 'Household', id: h.id, label: h.name });
      return { inviteCode: h.inviteCode };
    });
  }
}
