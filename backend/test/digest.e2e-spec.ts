process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'medexpiry_test';
process.env.DB_SYNC = 'true';
process.env.DB_DROP_SCHEMA = 'true';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-test-secret-test-secret';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AlertsService } from '../src/alerts/alerts.service';
import { DigestService } from '../src/alerts/digest.service';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { buildDigest, esc } from '../src/mail/digest.template';
import { MailService } from '../src/mail/mail.service';

const addDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

describe('buildDigest (the email text)', () => {
  it('summarises counts in the subject and groups lines by severity', () => {
    const d = buildDigest({ name: 'Amna Khan', appUrl: 'http://x.test/', lines: [
      { type: 'LOW_STOCK', message: 'Panadol is running low (2 tablets left).' },
      { type: 'EXPIRED', message: 'Old Syrup expired on 2026-01-01.' },
      { type: 'EXPIRING', message: 'Brufen expires in 5 days.' },
      { type: 'EXPIRING', message: 'Zyrtec expires in 9 days.' },
    ] });
    expect(d.subject).toBe('MedExpiry: 1 expired, 2 expiring soon, 1 running low');
    expect(d.text.indexOf('Expired')).toBeLessThan(d.text.indexOf('Expiring soon'));
    expect(d.text).toContain('Hi Amna,');
    expect(d.text).toContain('http://x.test/alerts'); // trailing slash handled
    expect(d.html).toContain('Open MedExpiry');
  });
  it('escapes user-typed medicine names so they cannot inject HTML into the email', () => {
    const evil = '<img src=x onerror=alert(1)> & "Co"';
    const d = buildDigest({ name: '<b>Eve</b>', appUrl: 'http://x', lines: [{ type: 'EXPIRING', message: `${evil} expires in 3 days.` }] });
    expect(d.html).not.toContain('<img');
    expect(d.html).not.toContain('<b>Eve');
    expect(d.html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Co&quot;');
    expect(esc(`'`)).toBe('&#39;');
  });
  it('has an all-clear version and caps very long lists', () => {
    expect(buildDigest({ name: 'A', appUrl: 'http://x', lines: [] }).subject).toContain('all clear');
    const many = Array.from({ length: 45 }, (_, i) => ({ type: 'LOW_STOCK' as const, message: `Med ${i} is running low.` }));
    const d = buildDigest({ name: 'A', appUrl: 'http://x', lines: many });
    expect(d.subject).toBe('MedExpiry: 45 running low');
    expect(d.text).toContain('and 15 more in the app');
  });
});

describe('Daily reminder emails (real PostgreSQL, fake mail server)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let alerts: AlertsService;
  let digest: DigestService;
  const send = jest.fn();
  let configured = true;
  const fakeMail = { isConfigured: () => configured, send };
  let admin: { token: string; id: string };
  let member: { token: string; id: string };
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailService).useValue(fakeMail).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer()) as any;
    alerts = app.get(AlertsService);
    digest = app.get(DigestService);

    const a = await http.post('/api/auth/register').send({ name: 'Amna Admin', email: 'amna@example.com', password: 'Admin@1234', mode: 'create', householdName: 'Mail Family' }).expect(201);
    admin = { token: a.body.accessToken, id: a.body.user.id };
    const code = (await http.get('/api/households/me').set(auth(admin.token)).expect(200)).body.inviteCode;
    const m = await http.post('/api/auth/register').send({ name: 'Mo Member', email: 'mo@example.com', password: 'Member@1234', mode: 'join', inviteCode: code }).expect(201);
    member = { token: m.body.accessToken, id: m.body.user.id };
    await http.post('/api/medicines').set(auth(admin.token)).send({ name: 'Brufen <b>400</b>', quantity: 20, unit: 'tablets', lowStockThreshold: 5, expiryDate: addDays(5) }).expect(201);
    await http.post('/api/medicines').set(auth(admin.token)).send({ name: 'Old Syrup', quantity: 1, unit: 'bottle', lowStockThreshold: 1, expiryDate: addDays(-10) }).expect(201);
  });
  afterAll(async () => { await app.close(); });
  beforeEach(() => { send.mockReset(); send.mockResolvedValue({ sent: true, mode: 'smtp' }); configured = true; });

  it('the daily job emails each member once with their new alerts, escaped', async () => {
    await alerts.dailyJob();
    expect(send).toHaveBeenCalledTimes(2); // admin + member
    const toAdmin = send.mock.calls.map((c) => c[0]).find((m) => m.to === 'amna@example.com');
    expect(toAdmin.subject).toBe('MedExpiry: 1 expired, 1 expiring soon');
    expect(toAdmin.html).toContain('Brufen &lt;b&gt;400&lt;/b&gt;'); // user-typed name is escaped
    expect(toAdmin.html).not.toContain('<b>400</b>');
  });

  it('the same alerts are never emailed twice', async () => {
    await alerts.dailyJob();
    await alerts.dailyJob();
    expect(send).not.toHaveBeenCalled();
  });

  it('people who turn reminders off get nothing; turning them back on works, and it is validated', async () => {
    await http.patch('/api/users/me').set(auth(member.token)).send({ emailReminders: 'maybe' }).expect(400);
    const off = await http.patch('/api/users/me').set(auth(member.token)).send({ emailReminders: false }).expect(200);
    expect(off.body.emailReminders).toBe(false);
    expect((await http.get('/api/auth/me').set(auth(member.token)).expect(200)).body.emailReminders).toBe(false);

    await http.post('/api/medicines').set(auth(admin.token)).send({ name: 'Cetrizine', quantity: 9, unit: 'tablets', lowStockThreshold: 2, expiryDate: addDays(10) }).expect(201);
    await alerts.dailyJob();
    expect(send.mock.calls.map((c) => c[0].to)).toEqual(['amna@example.com']); // member is skipped
    await http.patch('/api/users/me').set(auth(member.token)).send({ emailReminders: true }).expect(200);
  });

  it('a failed send is retried on the next run and one failure does not block others', async () => {
    await http.post('/api/medicines').set(auth(admin.token)).send({ name: 'Disprin', quantity: 9, unit: 'tablets', lowStockThreshold: 2, expiryDate: addDays(12) }).expect(201);
    send.mockRejectedValueOnce(new Error('SMTP down')); // first recipient fails
    await alerts.dailyJob();
    expect(send).toHaveBeenCalledTimes(2); // both tried
    send.mockClear(); send.mockResolvedValue({ sent: true, mode: 'smtp' });
    await alerts.dailyJob();
    expect(send).toHaveBeenCalledTimes(1); // only the one that failed is retried
  });

  it('does nothing (and does not break) when SMTP is not configured', async () => {
    configured = false;
    await http.post('/api/medicines').set(auth(admin.token)).send({ name: 'Vicks', quantity: 9, unit: 'tablets', lowStockThreshold: 2, expiryDate: addDays(14) }).expect(201);
    await alerts.dailyJob();
    expect(send).not.toHaveBeenCalled();
  });

  it('the test-email endpoint requires login, sends to the caller and is rate limited', async () => {
    await http.post('/api/users/me/test-email').expect(401);
    const r = await http.post('/api/users/me/test-email').set(auth(member.token)).expect(200);
    expect(r.body).toMatchObject({ sent: true, mode: 'smtp', to: 'mo@example.com' });
    expect(send.mock.calls[0][0].to).toBe('mo@example.com');
    send.mockRejectedValueOnce(new Error('535 Authentication failed'));
    const bad = await http.post('/api/users/me/test-email').set(auth(member.token)).expect(502);
    expect(bad.body.message).toContain('535 Authentication failed');
    for (let i = 0; i < 3; i++) await http.post('/api/users/me/test-email').set(auth(member.token)).expect(200);
    await http.post('/api/users/me/test-email').set(auth(member.token)).expect(429);
    expect(digest).toBeDefined();
  });

  it('never tries to email the reserved .test demo addresses', async () => {
    const reg = await http.post('/api/auth/register').send({ name: 'Demo', email: 'demo@medexpiry.test', password: 'Demo@1234', mode: 'create', householdName: 'Demo Home' }).expect(201);
    await http.post('/api/medicines').set(auth(reg.body.accessToken)).send({ name: 'DemoMed', quantity: 1, unit: 'tablets', lowStockThreshold: 2, expiryDate: addDays(3) }).expect(201);
    await alerts.dailyJob();
    expect(send.mock.calls.some((c) => c[0].to.endsWith('.test'))).toBe(false);
  });
});
