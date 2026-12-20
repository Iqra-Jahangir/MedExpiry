process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'medexpiry_test';
process.env.DB_SYNC = 'true';
process.env.DB_DROP_SCHEMA = 'true';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-test-secret-test-secret';

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { sanitize } from '../src/audit/audit.service';

const addDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

describe('MedExpiry API (end to end, real PostgreSQL)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let admin: { token: string; id: string };
  let member: { token: string; id: string };
  let inviteCode: string;
  let medId: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const api = (m: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string, token?: string) => {
    const r = (http as any)[m](`/api${url}`);
    return token ? r.set(auth(token)) : r;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer()) as any;
  });
  afterAll(async () => { await app.close(); });

  describe('Member 1 - auth & household', () => {
    it('registers a household admin (201) and hashes the password', async () => {
      const res = await api('post', '/auth/register').send({ name: 'Amna Admin', email: 'Admin@Test.com', password: 'Admin@1234', mode: 'create', householdName: 'Test Family' }).expect(201);
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.user.role).toBe('ADMIN');
      expect(res.body.user.email).toBe('admin@test.com');
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/);
      admin = { token: res.body.accessToken, id: res.body.user.id };
      const me = await api('get', '/households/me', admin.token).expect(200);
      inviteCode = me.body.inviteCode;
      expect(inviteCode).toHaveLength(6);
    });

    it('rejects duplicate email (409) and invalid input (400 with field errors)', async () => {
      await api('post', '/auth/register').send({ name: 'Dup', email: 'admin@test.com', password: 'Admin@1234', mode: 'create', householdName: 'X Family' }).expect(409);
      const bad = await api('post', '/auth/register').send({ name: 'A', email: 'nope', password: 'short', mode: 'create' }).expect(400);
      expect(bad.body.errors.length).toBeGreaterThanOrEqual(3);
      expect(bad.body.statusCode).toBe(400);
    });

    it('login works (200) and wrong password is rejected (401)', async () => {
      await api('post', '/auth/login').send({ email: 'admin@test.com', password: 'Admin@1234' }).expect(200);
      await api('post', '/auth/login').send({ email: 'admin@test.com', password: 'wrong-pass1' }).expect(401);
    });

    it('missing, malformed and expired tokens are all 401', async () => {
      await api('get', '/medicines').expect(401);
      await api('get', '/medicines', 'not.a.token').expect(401);
      const expired = app.get(JwtService).sign({ sub: admin.id }, { expiresIn: '-10s' });
      await api('get', '/medicines', expired).expect(401);
    });

    it('a member can join with the invite code; a wrong code is 404', async () => {
      await api('post', '/auth/register').send({ name: 'Mo Member', email: 'member@test.com', password: 'Member@1234', mode: 'join', inviteCode: 'ZZZZZZ' }).expect(404);
      const res = await api('post', '/auth/register').send({ name: 'Mo Member', email: 'member@test.com', password: 'Member@1234', mode: 'join', inviteCode: inviteCode.toLowerCase() }).expect(201);
      expect(res.body.user.role).toBe('MEMBER');
      member = { token: res.body.accessToken, id: res.body.user.id };
      const members = await api('get', '/households/members', member.token).expect(200);
      expect(members.body).toHaveLength(2);
      const mine = await api('get', '/households/me', member.token).expect(200);
      expect(mine.body.inviteCode).toBeUndefined(); // only admins see the code
    });

    it('only admins manage the household', async () => {
      await api('post', '/households/invite-code/regenerate', member.token).expect(403);
      await api('delete', `/households/members/${admin.id}`, member.token).expect(403);
      await api('patch', '/users/me/password', member.token).send({ currentPassword: 'Member@1234', newPassword: 'Member@5678' }).expect(200);
      await api('post', '/auth/login').send({ email: 'member@test.com', password: 'Member@5678' }).expect(200);
      await api('patch', '/users/me/password', member.token).send({ currentPassword: 'wrong', newPassword: 'Member@9999' }).expect(401);
    });
  });

  describe('Member 2 - inventory + audit trail', () => {
    it('member creates a medicine (201) and the audit entry is written', async () => {
      const res = await api('post', '/medicines', member.token).send({ name: 'Paracetamol 500mg', quantity: 6, unit: 'tablets', lowStockThreshold: 5, expiryDate: addDays(200), storage: 'ROOM_TEMPERATURE', forWhom: 'Everyone' }).expect(201);
      medId = res.body.id;
      const log = await api('get', '/audit-logs?action=MEDICINE_CREATE', admin.token).expect(200);
      expect(log.body.items[0]).toMatchObject({ action: 'MEDICINE_CREATE', entityId: medId, actorName: 'Mo Member', userId: member.id });
      expect(log.body.items[0].createdAt).toBeDefined();
    });

    it('invalid DTO is 400 with meaningful messages and writes nothing', async () => {
      const before = (await api('get', '/audit-logs', admin.token)).body.total;
      const res = await api('post', '/medicines', member.token).send({ name: '', quantity: -3, expiryDate: '2026-02-31', extra: 'hack' }).expect(400);
      expect(res.body.errors.join(' ')).toMatch(/quantity|date|name|extra/i);
      expect((await api('get', '/audit-logs', admin.token)).body.total).toBe(before);
    });

    it('UNAUTHORIZED change: member cannot delete (403), data and audit log untouched', async () => {
      await api('delete', `/medicines/${medId}`, member.token).expect(403);
      await api('get', `/medicines/${medId}`, member.token).expect(200);
      const del = await api('get', '/audit-logs?action=MEDICINE_DELETE', admin.token).expect(200);
      expect(del.body.total).toBe(0);
    });

    it('audit log is admin-only (member 403, no token 401)', async () => {
      await api('get', '/audit-logs', member.token).expect(403);
      await api('get', '/audit-logs').expect(401);
    });

    it('updates record a field-level diff; no-op updates write nothing', async () => {
      await api('patch', `/medicines/${medId}`, member.token).send({ notes: 'After meals' }).expect(200);
      const n = (await api('get', '/audit-logs?action=MEDICINE_UPDATE', admin.token)).body.total;
      await api('patch', `/medicines/${medId}`, member.token).send({ notes: 'After meals' }).expect(200);
      const log = await api('get', '/audit-logs?action=MEDICINE_UPDATE', admin.token);
      expect(log.body.total).toBe(n);
      expect(log.body.items[0].details.changes.notes.to).toBe('After meals');
    });

    it('WORKFLOW: using a dose lowers stock, writes audit, and alerts every member once', async () => {
      const use = await api('post', `/medicines/${medId}/use`, member.token).send({ amount: 2, note: 'headache' }).expect(200);
      expect(use.body).toMatchObject({ before: 6, after: 4, lowStockAlert: true });
      expect((await api('get', `/medicines/${medId}`, admin.token)).body.quantity).toBe(4);
      const hist = await api('get', `/medicines/${medId}/history`, member.token).expect(200);
      expect(hist.body[0]).toMatchObject({ action: 'MEDICINE_USE', actorName: 'Mo Member' });
      expect(hist.body[0].details).toMatchObject({ amount: 2, before: 6, after: 4 });
      for (const t of [admin.token, member.token]) {
        const n = await api('get', '/notifications?unread=true', t).expect(200);
        expect(n.body.some((x: any) => x.type === 'LOW_STOCK' && x.medicineId === medId)).toBe(true);
      }
      const again = await api('post', `/medicines/${medId}/use`, member.token).send({ amount: 1 }).expect(200);
      expect(again.body.lowStockAlert).toBe(false); // already below the line: no duplicate alert
      await api('post', `/medicines/${medId}/use`, member.token).send({ amount: 99 }).expect(400);
    });

    it('refill increases stock and records it', async () => {
      const r = await api('post', `/medicines/${medId}/refill`, member.token).send({ amount: 20, expiryDate: addDays(300) }).expect(200);
      expect(r.body.after).toBe(23);
      await api('post', `/medicines/${medId}/refill`, member.token).send({ amount: 0 }).expect(400);
    });

    it('expired medicine cannot be used without explicit override', async () => {
      const e = await api('post', '/medicines', admin.token).send({ name: 'Old Syrup', quantity: 1, unit: 'bottle', expiryDate: addDays(-10), lowStockThreshold: 1 }).expect(201);
      const r = await api('post', `/medicines/${e.body.id}/use`, admin.token).send({}).expect(400);
      expect(r.body.message).toMatch(/expired/i);
    });

    it('search, status filter, sort and CSV export work', async () => {
      expect((await api('get', '/medicines?search=parac', member.token)).body).toHaveLength(1);
      const exp = await api('get', '/medicines?status=EXPIRED', member.token);
      expect(exp.body.map((m: any) => m.name)).toEqual(['Old Syrup']);
      expect((await api('get', '/medicines?sort=name', member.token)).body[0].name).toBe('Old Syrup');
      await api('get', '/medicines?status=BOGUS', member.token).expect(400);
      const csv = await api('get', '/medicines/export.csv', member.token).expect(200);
      expect(csv.headers['content-type']).toMatch(/text\/csv/);
      expect(csv.text).toMatch(/Paracetamol 500mg/);
    });

    it('categories: admin manages, member can only read', async () => {
      const cats = await api('get', '/categories', member.token).expect(200);
      expect(cats.body.length).toBe(7);
      await api('post', '/categories', member.token).send({ name: 'Mine' }).expect(403);
      const c = await api('post', '/categories', admin.token).send({ name: 'Baby care' }).expect(201);
      await api('post', '/categories', admin.token).send({ name: 'Baby care' }).expect(409);
      await api('patch', `/medicines/${medId}`, member.token).send({ categoryId: c.body.id }).expect(200);
      await api('patch', `/medicines/${medId}`, member.token).send({ categoryId: '11111111-1111-4111-8111-111111111111' }).expect(400);
    });
  });

  describe('Member 3 - alerts, dashboard, reminders, analytics', () => {
    it('daily check creates expired alerts once, never duplicates', async () => {
      const first = await api('post', '/alerts/run-check', admin.token).expect(200);
      expect(first.body.created).toBeGreaterThan(0);
      const second = await api('post', '/alerts/run-check', admin.token).expect(200);
      expect(second.body.created).toBe(0);
      await api('post', '/alerts/run-check', member.token).expect(403);
      const n = await api('get', '/notifications', member.token);
      expect(n.body.some((x: any) => x.type === 'EXPIRED' && /Old Syrup/.test(x.message))).toBe(true);
    });

    it('alert lists, dashboard and shopping list reflect real data', async () => {
      expect((await api('get', '/alerts?type=expired', member.token)).body[0].name).toBe('Old Syrup');
      await api('get', '/alerts?type=nonsense', member.token).expect(400);
      const d = await api('get', '/dashboard', member.token).expect(200);
      expect(d.body.counts).toMatchObject({ total: 2, expired: 1 });
      expect(d.body.needsAttention[0].name).toBe('Old Syrup');
      expect(d.body.recentActivity.length).toBeGreaterThan(0);
      const shop = await api('get', '/alerts/shopping-list', member.token).expect(200);
      expect(shop.body[0]).toMatchObject({ name: 'Old Syrup', reason: 'EXPIRED' });
    });

    it('notifications can be marked read', async () => {
      const before = (await api('get', '/notifications/unread-count', member.token)).body.count;
      expect(before).toBeGreaterThan(0);
      await api('patch', '/notifications/read', member.token).send({}).expect(200);
      expect((await api('get', '/notifications/unread-count', member.token)).body.count).toBe(0);
    });

    it('reminder settings: everyone reads, only admin writes, input validated, change is audited', async () => {
      await api('put', '/reminders', member.token).send({ expiryLeadDays: 60, refillAlertsOn: true }).expect(403);
      await api('put', '/reminders', admin.token).send({ expiryLeadDays: 0, refillAlertsOn: true }).expect(400);
      await api('put', '/reminders', admin.token).send({ expiryLeadDays: 365, refillAlertsOn: false }).expect(200);
      expect((await api('get', '/reminders', member.token)).body).toEqual({ expiryLeadDays: 365, refillAlertsOn: false });
      // paracetamol now expires within 250 days -> becomes "expiring"
      expect((await api('get', '/alerts?type=expiring', member.token)).body.some((m: any) => m.id === medId)).toBe(true);
      expect((await api('get', '/audit-logs?action=REMINDER_UPDATE', admin.token)).body.total).toBe(1);
    });

    it('analytics returns category split, timeline, usage and waste figures', async () => {
      const a = await api('get', '/analytics', member.token).expect(200);
      expect(a.body.totals.medicines).toBe(2);
      expect(a.body.byCategory.length).toBeGreaterThan(0);
      expect(a.body.expiryTimeline.months).toHaveLength(6);
      expect(a.body.usage).toHaveLength(14);
      expect(a.body.usage.reduce((s: number, d: any) => s + d.doses, 0)).toBe(3);
    });
  });

  describe('Security', () => {
    it('admin deletes (200) and the audit entry records wasExpired', async () => {
      const list = (await api('get', '/medicines?status=EXPIRED', admin.token)).body;
      await api('delete', `/medicines/${list[0].id}`, admin.token).expect(200);
      await api('get', `/medicines/${list[0].id}`, admin.token).expect(404);
      const log = await api('get', '/audit-logs?action=MEDICINE_DELETE', admin.token);
      expect(log.body.items[0].details.wasExpired).toBe(true);
      expect((await api('get', '/analytics', admin.token)).body.waste.discardedExpired).toBe(1);
    });

    it('another household can not see or touch this household data', async () => {
      const other = await api('post', '/auth/register').send({ name: 'Other Admin', email: 'other@test.com', password: 'Other@1234', mode: 'create', householdName: 'Other Family' }).expect(201);
      const t = other.body.accessToken;
      await api('get', `/medicines/${medId}`, t).expect(404);
      await api('patch', `/medicines/${medId}`, t).send({ name: 'hacked' }).expect(404);
      await api('delete', `/medicines/${medId}`, t).expect(404);
      expect((await api('get', '/medicines', t)).body).toHaveLength(0);
      expect((await api('get', '/audit-logs', t)).body.items.every((i: any) => i.entityId !== medId)).toBe(true);
    });

    it('removed members lose access immediately', async () => {
      await api('delete', `/households/members/${member.id}`, admin.token).expect(200);
      await api('get', '/medicines', member.token).expect(401);
      const log = await api('get', '/audit-logs?action=MEMBER_REMOVE', admin.token);
      expect(log.body.total).toBe(1);
      await api('delete', `/households/members/${admin.id}`, admin.token).expect(400); // cannot remove yourself
    });

    it('the audit log never contains passwords, hashes or tokens', async () => {
      const all = JSON.stringify((await api('get', '/audit-logs?limit=100', admin.token)).body);
      expect(all).not.toMatch(/Admin@1234|Member@|passwordHash|accessToken|eyJ/);
      expect(sanitize({ ok: 1, password: 'x', nested: { accessToken: 'y', fine: 2 }, list: [{ secret: 1, a: 1 }] })).toEqual({ ok: 1, nested: { fine: 2 }, list: [{ a: 1 }] });
    });

    it('unknown ids and malformed ids return clean errors', async () => {
      await api('get', '/medicines/not-a-uuid', admin.token).expect(400);
      const r = await api('get', '/medicines/11111111-1111-4111-8111-111111111111', admin.token).expect(404);
      expect(r.body).toMatchObject({ statusCode: 404, message: 'Medicine not found' });
      expect(r.body.timestamp).toBeDefined();
    });
  });
});
