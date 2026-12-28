import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { NotificationsService } from '../alerts/notifications.service';
import { RemindersService } from '../alerts/reminders.service';
import { AuditService } from '../audit/audit.service';
import { Category } from '../categories/category.entity';
import { AuthUser } from '../common/decorators';
import { AuditAction, NotificationType } from '../common/enums';
import { computeStatus, daysUntil, toView } from '../common/medicine-status';
import { csvRow } from '../common/csv';
import { computeStockForecast, FORECAST_WINDOW_DAYS } from '../common/stock-forecast';
import { Person } from '../people/person.entity';
import { CreateMedicineDto, MarkOpenedDto, MedicineQueryDto, RefillDto, UpdateMedicineDto, UseDoseDto } from './dto/medicine.dto';
import { Medicine } from './medicine.entity';
import { SafetyService } from './safety.service';

@Injectable()
export class MedicinesService {
  constructor(
    @InjectRepository(Medicine) private repo: Repository<Medicine>,
    @InjectDataSource() private ds: DataSource,
    private audit: AuditService, private notifications: NotificationsService, private reminders: RemindersService, private safety: SafetyService,
  ) {}

  private async assertCategory(m: EntityManager, user: AuthUser, categoryId?: string | null) {
    if (categoryId && !(await m.exists(Category, { where: { id: categoryId, householdId: user.householdId } })))
      throw new BadRequestException('That category does not exist in your household');
  }
  /**
   * Keeps forPersonId and the forWhom text consistent. Picking a person (from this household only) sets the
   * text to their name; typing different text or clearing the person removes the link.
   */
  private async resolveForWhom<T extends UpdateMedicineDto>(m: EntityManager, user: AuthUser, dto: T, current?: Medicine): Promise<T> {
    if (dto.forPersonId) {
      const person = await m.findOne(Person, { where: { id: dto.forPersonId, householdId: user.householdId } });
      if (!person) throw new BadRequestException('That family member does not exist in your household');
      return { ...dto, forWhom: person.name };
    }
    if (dto.forPersonId === null && current?.forPersonId) return { ...dto, forWhom: dto.forWhom ?? null };
    if (dto.forPersonId === undefined && dto.forWhom !== undefined && current && dto.forWhom !== current.forWhom) return { ...dto, forPersonId: null };
    return dto;
  }
  private async load(m: EntityManager, user: AuthUser, id: string, lock = false) {
    const med = await m.findOne(Medicine, { where: { id, householdId: user.householdId }, ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
    if (!med) throw new NotFoundException('Medicine not found');
    return med;
  }

  async list(user: AuthUser, q: MedicineQueryDto) {
    const lead = (await this.reminders.forHousehold(user.householdId)).expiryLeadDays;
    const qb = this.repo.createQueryBuilder('m').leftJoinAndSelect('m.category', 'c').where('m.householdId = :h', { h: user.householdId });
    if (q.search) qb.andWhere('(m.name ILIKE :s OR m.activeIngredient ILIKE :s OR m.forWhom ILIKE :s OR m.notes ILIKE :s)', { s: `%${q.search.replace(/[%_]/g, '\\$&')}%` });
    if (q.categoryId) qb.andWhere('m.categoryId = :c', { c: q.categoryId });
    if (q.storage) qb.andWhere('m.storage = :st', { st: q.storage });
    let items = (await qb.getMany()).map((m) => toView(m, lead));
    if (q.status) items = items.filter((i) => (q.status === 'LOW' ? i.isLow && !i.isExpired : i.status === q.status));
    const sort = q.sort ?? 'expiry';
    items.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'quantity' ? a.quantity - b.quantity : a.daysLeft - b.daysLeft);
    return items;
  }

  private assertNotFuture(dateStr?: string | null) {
    if (dateStr && daysUntil(dateStr) > 0) throw new BadRequestException('Opened date cannot be in the future');
  }
  async get(user: AuthUser, id: string) {
    const lead = (await this.reminders.forHousehold(user.householdId)).expiryLeadDays;
    const m = await this.repo.findOne({ where: { id, householdId: user.householdId }, relations: { category: true, createdBy: true } });
    if (!m) throw new NotFoundException('Medicine not found');
    const view = toView(m, lead);
    const usageMap = await this.audit.usageTotalsLastDays(user.householdId, FORECAST_WINDOW_DAYS, id);
    const forecast = computeStockForecast(view.quantity, view.daysLeft, usageMap.get(id) ?? 0);
    return { ...view, forecast, createdBy: m.createdBy ? { id: m.createdBy.id, name: m.createdBy.name } : null };
  }

  create(user: AuthUser, dto: CreateMedicineDto) {
    this.assertNotFuture(dto.openedOn);
    return this.ds.transaction(async (m) => {
      await this.assertCategory(m, user, dto.categoryId);
      const data = await this.resolveForWhom(m, user, dto);
      const med = await m.save(Medicine, m.create(Medicine, { ...data, householdId: user.householdId, createdById: user.id }));
      await this.audit.log(m, user, AuditAction.MEDICINE_CREATE, { type: 'Medicine', id: med.id, label: med.name }, { quantity: med.quantity, expiryDate: med.expiryDate, openedOn: med.openedOn, useWithinDays: med.useWithinDays, activeIngredient: med.activeIngredient });
      return med;
    });
  }

  update(user: AuthUser, id: string, dto: UpdateMedicineDto) {
    this.assertNotFuture(dto.openedOn);
    return this.ds.transaction(async (m) => {
      const med = await this.load(m, user, id, true);
      if (dto.categoryId !== undefined) await this.assertCategory(m, user, dto.categoryId);
      const changes: Record<string, { from: any; to: any }> = {};
      for (const [k, v] of Object.entries(await this.resolveForWhom(m, user, dto, med))) if (v !== undefined && (med as any)[k] !== v) { changes[k] = { from: (med as any)[k], to: v }; (med as any)[k] = v; }
      if (!Object.keys(changes).length) return med;
      await m.save(Medicine, med);
      await this.audit.log(m, user, AuditAction.MEDICINE_UPDATE, { type: 'Medicine', id, label: med.name }, { changes });
      return med;
    });
  }

  remove(user: AuthUser, id: string) {
    return this.ds.transaction(async (m) => {
      const med = await this.load(m, user, id, true);
      const wasExpired = computeStatus(med, 0).isExpired;
      await m.delete(Medicine, { id });
      await this.audit.log(m, user, AuditAction.MEDICINE_DELETE, { type: 'Medicine', id, label: med.name }, { wasExpired, quantityLeft: med.quantity });
      return { removed: true };
    });
  }

  /** Pre-dose safety warnings for the warning dialog; records nothing. */
  async safetyCheck(user: AuthUser, id: string, personId?: string) {
    const med = await this.repo.findOne({ where: { id, householdId: user.householdId } });
    if (!med) throw new NotFoundException('Medicine not found');
    return this.safety.check(user, med, personId);
  }

  /**
   * The main multi-entity workflow. Safety warnings are checked FIRST (outside
   * the transaction, so no row lock is held during the openFDA lookup): if there
   * are warnings and the person has not confirmed them, nothing is recorded and
   * a 409 carries the warnings back for the dialog. Then, in ONE transaction:
   * lock the medicine row, decrease stock, write an audit entry (including any
   * confirmed warnings) and - when stock crosses the low-stock line - notify
   * every household member.
   */
  async useDose(user: AuthUser, id: string, dto: UseDoseDto, opts: { courseId?: string } = {}) {
    const amount = dto.amount ?? 1;
    const existing = await this.repo.findOne({ where: { id, householdId: user.householdId } });
    if (!existing) throw new NotFoundException('Medicine not found');
    const st0 = computeStatus(existing, 0);
    if (st0.isExpired && !dto.allowExpired) {
      const why = st0.expiredDueToOpening ? ` (shelf life after opening)` : '';
      throw new BadRequestException(`${existing.name} expired on ${st0.effectiveExpiryDate}${why}. Do not use expired medicine - discard it safely.`);
    }
    const safety = await this.safety.check(user, existing, dto.personId);
    if (safety.warnings.length && !dto.confirmWarnings) {
      throw new ConflictException({
        message: 'Safety warnings need your confirmation before this dose is recorded.',
        code: 'SAFETY_WARNINGS',
        warnings: safety.warnings,
        source: safety.source,
        disclaimer: safety.disclaimer,
        person: safety.person,
      });
    }
    return this.ds.transaction(async (m) => {
      const med = await this.load(m, user, id, true);
      const st = computeStatus(med, 0);
      if (st.isExpired && !dto.allowExpired) {
        const why = st.expiredDueToOpening ? ` (shelf life after opening)` : '';
        throw new BadRequestException(`${med.name} expired on ${st.effectiveExpiryDate}${why}. Do not use expired medicine - discard it safely.`);
      }
      if (med.quantity < amount) throw new BadRequestException(`Only ${med.quantity} ${med.unit} of ${med.name} left`);
      const before = med.quantity;
      med.quantity = before - amount;
      await m.save(Medicine, med);
      await this.audit.log(m, user, AuditAction.MEDICINE_USE, { type: 'Medicine', id, label: med.name }, {
        amount, before, after: med.quantity, note: dto.note,
        personId: safety.person.id, personName: safety.person.name,
        ...(opts.courseId ? { courseId: opts.courseId } : {}),
        ...(safety.warnings.length
          ? { safetyWarningsConfirmed: safety.warnings, safetySource: safety.source }
          : { safetyWarningsConfirmed: [] }),
      });
      let lowStockAlert = false;
      const settings = await this.reminders.forHousehold(user.householdId, m);
      if (settings.refillAlertsOn && before > med.lowStockThreshold && med.quantity <= med.lowStockThreshold) {
        const created = await this.notifications.notifyHousehold(m, user.householdId, [{
          type: NotificationType.LOW_STOCK, medicineId: id, dedupeKey: `LOW:${id}:${med.lastRefilledAt ? med.lastRefilledAt.getTime() : 0}`,
          message: med.quantity === 0 ? `${med.name} has run out.` : `${med.name} is running low (${med.quantity} ${med.unit} left).`,
        }]);
        lowStockAlert = created > 0;
      }
      return { id, name: med.name, before, after: med.quantity, unit: med.unit, lowStockAlert, safetyWarnings: safety.warnings, person: safety.person };
    });
  }

  refill(user: AuthUser, id: string, dto: RefillDto) {
    return this.ds.transaction(async (m) => {
      const med = await this.load(m, user, id, true);
      const before = med.quantity;
      med.quantity += dto.amount;
      med.lastRefilledAt = new Date();
      if (dto.expiryDate) med.expiryDate = dto.expiryDate;
      await m.save(Medicine, med);
      await this.audit.log(m, user, AuditAction.MEDICINE_REFILL, { type: 'Medicine', id, label: med.name }, { amount: dto.amount, before, after: med.quantity, newExpiryDate: dto.expiryDate });
      return { id, name: med.name, before, after: med.quantity, expiryDate: med.expiryDate };
    });
  }

  markOpened(user: AuthUser, id: string, dto: MarkOpenedDto) {
    const openedOn = dto.openedOn ?? new Date().toISOString().slice(0, 10);
    this.assertNotFuture(openedOn);
    return this.ds.transaction(async (m) => {
      const med = await this.load(m, user, id, true);
      const previousOpenedOn = med.openedOn;
      med.openedOn = openedOn;
      if (dto.useWithinDays !== undefined) med.useWithinDays = dto.useWithinDays;
      await m.save(Medicine, med);
      const lead = (await this.reminders.forHousehold(user.householdId, m)).expiryLeadDays;
      const view = toView(med, lead);
      await this.audit.log(
        m,
        user,
        AuditAction.MEDICINE_OPEN,
        { type: 'Medicine', id, label: med.name },
        { openedOn: med.openedOn, previousOpenedOn, useWithinDays: med.useWithinDays, effectiveExpiryDate: view.effectiveExpiryDate },
      );
      return view;
    });
  }

  async history(user: AuthUser, id: string) {
    await this.get(user, id); // 404 if it is not in this household
    return this.audit.forMedicine(user, id);
  }

  async exportCsv(user: AuthUser) {
    const rows = await this.list(user, {});
    const head = ['Name', 'Active ingredient', 'Category', 'Quantity', 'Unit', 'Low-stock at', 'Expiry date', 'Opened on', 'Use within (days)', 'Effective expiry', 'Days left', 'Status', 'Storage', 'For', 'Notes'];
    return [csvRow(head), ...rows.map((r) => csvRow([r.name, r.activeIngredient, r.category?.name, r.quantity, r.unit, r.lowStockThreshold, r.expiryDate, r.openedOn, r.useWithinDays, r.effectiveExpiryDate, r.daysLeft, r.status, r.storage, r.forWhom, r.notes]))].join('\n');
  }
}
