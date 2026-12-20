import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, FindOptionsWhere, Repository } from 'typeorm';
import { AuthUser } from '../common/decorators';
import { AuditAction } from '../common/enums';
import { AuditLog } from './audit-log.entity';

const SECRET_KEY = /pass(word)?|token|secret|hash|authorization/i;

/** Removes anything that looks like a secret before it can reach the log. */
export function sanitize(value: any): any {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !SECRET_KEY.test(k)).map(([k, v]) => [k, sanitize(v)]));
  }
  return value;
}

export interface AuditQuery { from?: string; to?: string; userId?: string; action?: string; page?: number; limit?: number }

@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private repo: Repository<AuditLog>) {}

  /** Always called inside the same DB transaction as the change it describes. */
  async log(
    manager: EntityManager,
    actor: Pick<AuthUser, 'id' | 'name' | 'householdId'>,
    action: AuditAction,
    entity: { type: string; id?: string | null; label?: string | null },
    details: Record<string, any> = {},
  ) {
    await manager.insert(AuditLog, {
      action, entityType: entity.type, entityId: entity.id ?? null, entityLabel: entity.label ?? null,
      details: sanitize(details), userId: actor.id, actorName: actor.name, householdId: actor.householdId,
    });
  }

  async list(user: AuthUser, q: AuditQuery) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
    const qb = this.repo.createQueryBuilder('a').where('a.householdId = :h', { h: user.householdId });
    if (q.userId) qb.andWhere('a.userId = :u', { u: q.userId });
    if (q.action) qb.andWhere('a.action = :act', { act: q.action });
    if (q.from) qb.andWhere('a.createdAt >= :from', { from: new Date(q.from) });
    if (q.to) qb.andWhere('a.createdAt < :to', { to: new Date(new Date(q.to).getTime() + 86400000) });
    const [items, total] = await qb.orderBy('a.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  forMedicine(user: AuthUser, medicineId: string) {
    return this.repo.find({ where: { householdId: user.householdId, entityType: 'Medicine', entityId: medicineId } as FindOptionsWhere<AuditLog>, order: { createdAt: 'DESC' }, take: 100 });
  }
}
