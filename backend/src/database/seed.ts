import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { AlertsService } from '../alerts/alerts.service';
import { Category } from '../categories/category.entity';
import { CoursesService } from '../courses/courses.service';
import { AuthUser } from '../common/decorators';
import { AuditAction, Role, StorageType } from '../common/enums';
import { Household } from '../households/household.entity';
import { HouseholdsService } from '../households/households.service';
import { MedicinesService } from '../medicines/medicines.service';
import { PeopleService } from '../people/people.service';
import { User } from '../users/user.entity';
import { AuditService } from '../audit/audit.service';

const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/** Demo data: 1 household, 2 accounts, 10 medicines in every status, a week of history and alerts. Safe to run twice. */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const ds = app.get(DataSource);
  if (await ds.getRepository(User).exists({ where: { email: 'demoadmin@medexpiry.test' } })) {
    console.log('Demo data already present - nothing to do.');
    return app.close();
  }
  const hh = await ds.transaction(async (m) => {
    const h = await app.get(HouseholdsService).createWithDefaults(m, 'Khan Family');
    h.inviteCode = 'DEMO42';
    await m.save(Household, h);
    return h;
  });
  const mk = async (name: string, email: string, password: string, role: Role, allergies?: string) => {
    const u = await ds.getRepository(User).save({ name, email, role, householdId: hh.id, allergies: allergies ?? null, passwordHash: await bcrypt.hash(password, 10) });
    return { id: u.id, name: u.name, email: u.email, role: u.role, householdId: hh.id } as AuthUser;
  };
  const admin = await mk('Ayesha Khan', 'demoadmin@medexpiry.test', 'Admin@123', Role.ADMIN, 'ibuprofen');
  const member = await mk('Bilal Khan', 'demomember@medexpiry.test', 'Member@123', Role.MEMBER);
  await ds.transaction((m) => app.get(AuditService).log(m, admin, AuditAction.HOUSEHOLD_CREATE, { type: 'Household', id: hh.id, label: hh.name }));

  const cats = Object.fromEntries((await ds.getRepository(Category).find({ where: { householdId: hh.id } })).map((c) => [c.name, c.id]));
  const meds = app.get(MedicinesService);
  const R = StorageType.ROOM_TEMPERATURE, F = StorageType.FRIDGE, D = StorageType.AWAY_FROM_LIGHT, C = StorageType.COOL_DRY_PLACE;
  const rows: [string, string, number, string, number, number, StorageType, string?, string?][] = [
    ['Paracetamol 500mg', 'Pain relief', 18, 'tablets', 8, 320, R, 'Everyone', 'paracetamol'],
    ['Ibuprofen 400mg', 'Pain relief', 6, 'tablets', 8, 210, R, 'Adults', 'ibuprofen'],
    ['Cough syrup', 'Cold & flu', 1, 'bottle', 1, 12, C, 'Bilal'],
    ['Cetirizine 10mg', 'Allergy', 14, 'tablets', 5, 90, R, 'Ayesha', 'cetirizine'],
    ['Antiseptic cream', 'First aid', 1, 'tube', 1, -20, R],
    ['Vitamin D3', 'Vitamins', 40, 'capsules', 10, 400, D, 'Everyone', 'cholecalciferol'],
    ['Amoxicillin 250mg', 'Prescription', 21, 'capsules', 4, 30, R, 'Bilal', 'amoxicillin'],
    ['Eye drops', 'First aid', 1, 'bottle', 1, 25, F, 'Ayesha'],
    ['Oral rehydration salts', 'Other', 8, 'sachets', 3, 500, R, 'Everyone'],
    ['Old flu tablets', 'Cold & flu', 12, 'tablets', 4, -45, R, 'Everyone'],
  ];
  const ids: Record<string, string> = {};
  for (const [name, cat, quantity, unit, lowStockThreshold, offset, storage, forWhom, activeIngredient] of rows) {
    const created = await meds.create(admin, { name, categoryId: cats[cat], quantity, unit, lowStockThreshold, expiryDate: day(offset), storage, forWhom, activeIngredient });
    ids[name] = created.id;
  }
  // Family members without accounts, with medicines linked to them (age and allergies feed the dose safety checks).
  const people = app.get(PeopleService, { strict: false });
  const thisYear = new Date().getUTCFullYear();
  const zainab = await people.create(admin, { name: 'Zainab', birthYear: thisYear - 6, allergies: ['Penicillin'] });
  const dada = await people.create(admin, { name: 'Dada Jan', birthYear: thisYear - 74, allergies: ['Aspirin', 'Sulfa drugs'] });
  await meds.update(admin, ids['Cough syrup'], { forPersonId: zainab.id });
  await meds.update(admin, ids['Eye drops'], { forPersonId: dada.id });
  // A little history so the activity feed, usage chart and per-medicine history are not empty.
  for (const [who, name, amount] of [[member, 'Paracetamol 500mg', 2], [admin, 'Cetirizine 10mg', 1], [member, 'Paracetamol 500mg', 1], [admin, 'Vitamin D3', 1], [member, 'Vitamin D3', 1], [admin, 'Ibuprofen 400mg', 2], [member, 'Paracetamol 500mg', 2]] as const)
    await meds.useDose(who, ids[name], { amount, confirmWarnings: true }); // demo history: warnings already 'confirmed'
  await meds.refill(admin, ids['Ibuprofen 400mg'], { amount: 0 + 6 });
  await ds.query(`UPDATE audit_logs SET "createdAt" = now() - (random() * 12 || ' days')::interval WHERE action = 'MEDICINE_USE' AND "householdId" = $1`, [hh.id]);
  // Demo dose course: Bilal's amoxicillin, 1 capsule 3 times a day for 7 days, started 2 days ago.
  const courses = app.get(CoursesService);
  const course = await courses.create(admin, { medicineId: ids['Amoxicillin 250mg'], personId: member.id, doseAmount: 1, timesPerDay: 3, startDate: day(-2), endDate: day(4), notes: 'Take after food' });
  for (let i = 0; i < 7; i++) await courses.taken(member, course.id, { confirmWarnings: true });
  // Spread those taken doses over the last two days so adherence/streaks look real.
  const takenLogs: { id: string }[] = await ds.query(
    `SELECT id FROM audit_logs WHERE action = 'MEDICINE_USE' AND details ->> 'courseId' = $1 ORDER BY "createdAt" ASC`, [course.id]);
  const hoursAgo = [50, 44, 38, 26, 20, 14, 2];
  for (const [i, log] of takenLogs.entries())
    await ds.query(`UPDATE audit_logs SET "createdAt" = now() - ($1 || ' hours')::interval WHERE id = $2`, [String(hoursAgo[i] ?? 1), log.id]);
  const alerts = await app.get(AlertsService).runCheck(hh.id);
  console.log(`Seeded Khan Family: ${rows.length} medicines, ${alerts.created} notifications.`);
  console.log('  Admin:  demoadmin@medexpiry.test  / Admin@123');
  console.log('  Member: demomember@medexpiry.test / Member@123   (invite code DEMO42)');
  await app.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
