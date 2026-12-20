import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { AuthUser } from '../common/decorators';
import { NotificationType } from '../common/enums';
import { User } from '../users/user.entity';
import { Notification } from './notification.entity';

export interface NewNotification { type: NotificationType; message: string; medicineId: string | null; dedupeKey: string }

@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(Notification) private repo: Repository<Notification>) {}

  /** Creates one notification per household member. Duplicates (same dedupeKey) are silently skipped. Returns how many were new. */
  async notifyHousehold(manager: EntityManager, householdId: string, items: NewNotification[]): Promise<number> {
    if (!items.length) return 0;
    const members = await manager.find(User, { where: { householdId }, select: ['id'] });
    const rows = members.flatMap((u) => items.map((i) => ({ userId: u.id, householdId, ...i })));
    if (!rows.length) return 0;
    const res = await manager.createQueryBuilder().insert().into(Notification).values(rows).orIgnore().returning('id').execute();
    return res.raw.length;
  }

  list(user: AuthUser, unreadOnly = false) {
    return this.repo.find({ where: { userId: user.id, ...(unreadOnly ? { isRead: false } : {}) }, order: { createdAt: 'DESC' }, take: 100 });
  }
  unreadCount(user: AuthUser) { return this.repo.count({ where: { userId: user.id, isRead: false } }); }

  async markRead(user: AuthUser, ids?: string[]) {
    const res = await this.repo.update({ userId: user.id, isRead: false, ...(ids?.length ? { id: In(ids) } : {}) }, { isRead: true });
    return { updated: res.affected ?? 0 };
  }
}
