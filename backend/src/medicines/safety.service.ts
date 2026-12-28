import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { AuthUser } from '../common/decorators';
import { AuditAction } from '../common/enums';
import {
  RecentUse, SAFETY_DISCLAIMER, SAFETY_SOURCE, SafetyWarning,
  allergyMatches, duplicateIngredientUses, normalizeIngredient,
} from '../common/safety-checks';
import { Person } from '../people/person.entity';
import { User } from '../users/user.entity';
import { DrugInteractionsService } from './drug-interactions.service';
import { Medicine } from './medicine.entity';

/** "Taken recently" window for duplicate-ingredient and interaction checks. */
export const RECENT_WINDOW_HOURS = 24;

export interface SafetyCheckResult {
  warnings: SafetyWarning[];
  ingredientKnown: boolean;
  person: { id: string; name: string };
  source: string;
  disclaimer: string;
}

/**
 * Pre-dose safety warnings (Member 2): allergy match for the chosen person,
 * same active ingredient taken recently from another medicine, and known
 * interactions from openFDA. Warnings never block by themselves - the caller
 * asks the person to cancel or confirm, and the confirmation is audited.
 */
@Injectable()
export class SafetyService {
  constructor(
    @InjectRepository(Medicine) private medicines: Repository<Medicine>,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Person) private people: Repository<Person>,
    @InjectRepository(AuditLog) private auditLogs: Repository<AuditLog>,
    private drugApi: DrugInteractionsService,
  ) {}

  async check(user: AuthUser, med: Medicine, personId?: string): Promise<SafetyCheckResult> {
    const person = await this.findTaker(user.householdId, personId ?? user.id);
    if (!person) throw new BadRequestException('That person is not in your household');

    const warnings: SafetyWarning[] = [];
    const ingredient = med.activeIngredient?.trim() || null;

    for (const term of allergyMatches(person.allergies, ingredient, med.name)) {
      warnings.push({
        type: 'ALLERGY',
        message: `${person.name} has "${term}" recorded as an allergy, and ${med.name}${ingredient ? ` contains ${ingredient}` : ''}.`,
      });
    }

    const recent = await this.recentUses(user.householdId, person.id);
    for (const dup of duplicateIngredientUses(recent, ingredient, med.id)) {
      warnings.push({
        type: 'DUPLICATE_INGREDIENT',
        message: `${person.name} already took ${dup.medicineName} (also ${ingredient}) in the last ${RECENT_WINDOW_HOURS} hours. Taking ${med.name} too could double up on ${ingredient}.`,
      });
    }

    if (ingredient) {
      const others = recent
        .filter((r) => r.medicineId !== med.id && r.activeIngredient && normalizeIngredient(r.activeIngredient) !== normalizeIngredient(ingredient))
        .map((r) => r.activeIngredient as string);
      if (others.length) {
        const check = await this.drugApi.checkInteractions(ingredient, others);
        if (check.status === 'unavailable') {
          warnings.push({
            type: 'CHECK_UNAVAILABLE',
            message: `The interaction check could not run, so interactions between ${ingredient} and what ${person.name} took recently were NOT checked.`,
            detail: check.reason,
          });
        }
        for (const hit of check.interactions) {
          warnings.push({
            type: 'INTERACTION',
            message: `The ${SAFETY_SOURCE} label for ${ingredient} mentions ${hit.ingredient}, which ${person.name} took in the last ${RECENT_WINDOW_HOURS} hours.`,
            detail: hit.excerpt,
          });
        }
      }
    }

    return {
      warnings,
      ingredientKnown: !!ingredient,
      person: { id: person.id, name: person.name },
      source: SAFETY_SOURCE,
      disclaimer: SAFETY_DISCLAIMER,
    };
  }

  /** An account holder or a family profile, from this household only. */
  private async findTaker(householdId: string, id: string) {
    const account = await this.users.findOne({ where: { id, householdId } });
    if (account) return account;
    const profile = await this.people.findOne({ where: { id, householdId } });
    return profile && { id: profile.id, name: profile.name, allergies: profile.allergies.join(', ') };
  }

  /** MEDICINE_USE entries for this person in the recent window, with ingredients. */
  private async recentUses(householdId: string, personId: string): Promise<RecentUse[]> {
    const since = new Date(Date.now() - RECENT_WINDOW_HOURS * 3600_000);
    const logs = await this.auditLogs.find({
      where: { householdId, action: AuditAction.MEDICINE_USE, createdAt: MoreThan(since) },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const mine = logs.filter((l) => l.entityId && ((l.details?.personId ?? l.userId) === personId));
    if (!mine.length) return [];
    const meds = await this.medicines.find({ where: { id: In([...new Set(mine.map((l) => l.entityId as string))]), householdId } });
    const byId = new Map(meds.map((m) => [m.id, m]));
    return mine.flatMap((l) => {
      const m = byId.get(l.entityId as string);
      return m ? [{ medicineId: m.id, medicineName: m.name, activeIngredient: m.activeIngredient, takenAt: l.createdAt }] : [];
    });
  }
}
