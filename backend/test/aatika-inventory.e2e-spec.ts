process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'medexpiry_test';
process.env.DB_SYNC = 'true';
process.env.DB_DROP_SCHEMA = 'true';
process.env.JWT_SECRET = 'test-secret';

import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { csvEscape } from '../src/common/csv';
import { computeAdherence, generateSchedule } from '../src/common/dose-schedule';
import { allergyMatches, duplicateIngredientUses, interactionMentions } from '../src/common/safety-checks';
import { DrugInteractionsService } from '../src/medicines/drug-interactions.service';

const addDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

describe('Dose schedules and adherence (pure logic)', () => {
  const course = { startDate: '2026-12-01', endDate: '2026-12-07', timesPerDay: 3, doseAmount: 1 };

  it('generates 3 slots a day for 7 days at spread-out times', () => {
    const slots = generateSchedule(course);
    expect(slots).toHaveLength(21);
    expect(slots.slice(0, 3).map((s) => s.time)).toEqual(['08:00', '14:00', '20:00']);
    expect(slots[0].slotAt).toBe('2026-12-01T08:00:00.000Z');
    expect(slots[20].date).toBe('2026-12-07');
    expect(generateSchedule({ ...course, timesPerDay: 1 })).toHaveLength(7);
    expect(() => generateSchedule({ ...course, timesPerDay: 7 })).toThrow();
  });

  it('detects missed doses, adherence % and streaks', () => {
    // Took all 3 on Dec 1 and Dec 2, only the morning dose on Dec 3; now Dec 3 evening.
    const taken = [
      '2026-12-01T08:05:00Z', '2026-12-01T14:10:00Z', '2026-12-01T20:00:00Z',
      '2026-12-02T07:30:00Z', '2026-12-02T14:00:00Z', '2026-12-02T21:00:00Z',
      '2026-12-03T08:20:00Z',
    ].map((t) => new Date(t));
    const { adherence, slots } = computeAdherence(course, taken, new Date('2026-12-03T20:45:00Z'));
    expect(adherence.status).toBe('ACTIVE');
    expect(adherence.dueSlots).toBe(9);
    expect(adherence.takenSlots).toBe(7);
    expect(adherence.missedSlots).toBe(1); // Dec 3 14:00; the 20:00 slot is still DUE within the hour
    expect(slots.find((s) => s.date === '2026-12-03' && s.time === '20:00')?.status).toBe('DUE');
    expect(adherence.adherencePct).toBe(78);
    expect(adherence.longestStreakDays).toBe(2);
    expect(adherence.currentStreakDays).toBe(2); // today incomplete, streak counts back from yesterday
    expect(adherence.nextSlot?.date).toBe('2026-12-03');
  });

  it('notes tablets left over when a course has ended', () => {
    const { adherence } = computeAdherence(course, [], new Date('2026-12-10T09:00:00Z'),
      { quantity: 5, unit: 'capsules', medicineName: 'Amoxicillin 250mg' });
    expect(adherence.status).toBe('ENDED');
    expect(adherence.missedSlots).toBe(21);
    expect(adherence.adherencePct).toBe(0);
    expect(adherence.leftoverNote).toMatch(/5 capsules of Amoxicillin 250mg left over/);
    const none = computeAdherence(course, [], new Date('2026-12-10T09:00:00Z'),
      { quantity: 0, unit: 'capsules', medicineName: 'Amoxicillin 250mg' });
    expect(none.adherence.leftoverNote).toBeNull();
  });
});

describe('Safety-check helpers (pure logic)', () => {
  it('matches allergies against ingredient and medicine name', () => {
    expect(allergyMatches('Penicillin, amoxicillin', 'amoxicillin', 'Amoxil 250mg')).toEqual(['amoxicillin']);
    expect(allergyMatches('ibuprofen', null, 'Ibuprofen 400mg')).toEqual(['ibuprofen']);
    expect(allergyMatches('peanuts', 'paracetamol', 'Panadol')).toEqual([]);
    expect(allergyMatches(null, 'paracetamol', 'Panadol')).toEqual([]);
  });

  it('finds duplicate-ingredient uses from other medicines only', () => {
    const recent = [
      { medicineId: 'a', medicineName: 'Panadol', activeIngredient: 'Paracetamol', takenAt: new Date() },
      { medicineId: 'b', medicineName: 'Calpol', activeIngredient: 'paracetamol', takenAt: new Date() },
      { medicineId: 'c', medicineName: 'Brufen', activeIngredient: 'ibuprofen', takenAt: new Date() },
    ];
    expect(duplicateIngredientUses(recent, 'paracetamol', 'a').map((r) => r.medicineName)).toEqual(['Calpol']);
    expect(duplicateIngredientUses(recent, null, 'a')).toEqual([]);
  });

  it('finds interaction mentions in label text', () => {
    const hits = interactionMentions('Concomitant use with aspirin increases bleeding risk. Avoid alcohol.', ['aspirin', 'metformin']);
    expect(hits).toHaveLength(1);
    expect(hits[0].ingredient).toBe('aspirin');
    expect(hits[0].excerpt).toMatch(/aspirin increases bleeding/);
  });

  it('escapes spreadsheet formulas in CSV cells', () => {
    expect(csvEscape('=2+5+cmd')).toBe('"\'=2+5+cmd"');
    expect(csvEscape(' @SUM(A1:A2)')).toBe('"\' @SUM(A1:A2)"');
    expect(csvEscape('+2+2')).toBe('"\'+2+2"');
    expect(csvEscape('-2+2')).toBe('"\'-2+2"');
    expect(csvEscape('@2+2')).toBe('"\'@2+2"');
    expect(csvEscape(-5)).toBe('-5'); // a real negative number stays a number
    expect(csvEscape('Hello, "world"')).toBe('"Hello, ""world"""');
    expect(csvEscape(null)).toBe('');
    expect(csvEscape('Paracetamol')).toBe('Paracetamol');
  });
});

describe('DrugInteractionsService (mocked openFDA)', () => {
  const cfg = { get: (_k: string, d?: string) => d } as unknown as ConfigService;
  afterEach(() => jest.restoreAllMocks());

  it('returns interactions mentioned in the label', async () => {
    (global as any).fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [{ drug_interactions: ['Warfarin with aspirin may increase bleeding.'] }] }),
    });
    const r = await new DrugInteractionsService(cfg).checkInteractions('warfarin', ['aspirin']);
    expect(r.status).toBe('ok');
    expect(r.interactions[0].ingredient).toBe('aspirin');
    expect((global as any).fetch.mock.calls[0][0]).toContain('api.fda.gov/drug/label.json');
  });

  it('reports unavailable (never throws) when the API is down or has no label', async () => {
    (global as any).fetch = jest.fn().mockRejectedValue(new Error('network down'));
    const down = await new DrugInteractionsService(cfg).checkInteractions('warfarin', ['aspirin']);
    expect(down.status).toBe('unavailable');
    expect(down.reason).toMatch(/could be checked/);
    (global as any).fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });
    const missing = await new DrugInteractionsService(cfg).checkInteractions('unknownium', ['aspirin']);
    expect(missing.status).toBe('unavailable');
  });

  it('does not call the API when nothing else was taken recently', async () => {
    (global as any).fetch = jest.fn();
    const r = await new DrugInteractionsService(cfg).checkInteractions('warfarin', []);
    expect(r).toMatchObject({ status: 'ok', interactions: [] });
    expect((global as any).fetch).not.toHaveBeenCalled();
  });
});

describe('Member 2 cards end to end (real PostgreSQL, mocked drug API)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let admin: { token: string; id: string };
  let member: { token: string; id: string };
  const ids: Record<string, string> = {};
  let drugMode: 'interaction' | 'unavailable' | 'ok' = 'interaction';
  const fakeDrugApi = {
    checkInteractions: jest.fn(async (ingredient: string, others: string[]) => {
      if (drugMode === 'unavailable')
        return { status: 'unavailable', source: 'openFDA drug labels (api.fda.gov)', interactions: [], reason: 'mocked outage' };
      if (drugMode === 'interaction' && ingredient === 'warfarin' && others.includes('aspirin'))
        return { status: 'ok', source: 'openFDA drug labels (api.fda.gov)', interactions: [{ ingredient: 'aspirin', excerpt: '…warfarin with aspirin may increase bleeding…' }] };
      return { status: 'ok', source: 'openFDA drug labels (api.fda.gov)', interactions: [] };
    }),
  };
  const api = (m: 'get' | 'post' | 'patch' | 'delete', url: string, token?: string) => {
    const r = (http as any)[m](`/api${url}`);
    return token ? r.set({ Authorization: `Bearer ${token}` }) : r;
  };
  const mkMed = async (name: string, activeIngredient: string, quantity = 21) => {
    const res = await api('post', '/medicines', admin.token)
      .send({ name, activeIngredient, quantity, unit: 'capsules', lowStockThreshold: 2, expiryDate: addDays(90) }).expect(201);
    ids[name] = res.body.id;
    return res.body;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DrugInteractionsService).useValue(fakeDrugApi)
      .compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer()) as any;

    const a = await api('post', '/auth/register').send({ name: 'Aatika Admin', email: 'aatika@test.com', password: 'Admin@1234', mode: 'create', householdName: 'Safety Family' }).expect(201);
    admin = { token: a.body.accessToken, id: a.body.user.id };
    const code = (await api('get', '/households/me', admin.token)).body.inviteCode;
    const m = await api('post', '/auth/register').send({ name: 'Bilal Member', email: 'bilal@test.com', password: 'Member@1234', mode: 'join', inviteCode: code }).expect(201);
    member = { token: m.body.accessToken, id: m.body.user.id };
    await api('patch', '/users/me', member.token).send({ allergies: 'amoxicillin, penicillin' }).expect(200);

    await mkMed('Amoxil 250mg', 'amoxicillin');
    await mkMed('Augmentin 625mg', 'amoxicillin', 10);
    await mkMed('Aspirin 75mg', 'aspirin', 30);
    await mkMed('Warfarin 5mg', 'warfarin', 30);
    await mkMed('Metformin 500mg', 'metformin', 30);
  });
  afterAll(async () => { await app.close(); });

  it('stores activeIngredient and finds medicines by searching it', async () => {
    const found = await api('get', '/medicines?search=amoxicillin', admin.token).expect(200);
    expect(found.body.map((x: any) => x.name).sort()).toEqual(['Amoxil 250mg', 'Augmentin 625mg']);
    expect(found.body[0].activeIngredient).toBe('amoxicillin');
  });

  it('ALLERGY: warning first (409, nothing recorded), confirm records and is audited', async () => {
    const check = await api('post', `/medicines/${ids['Amoxil 250mg']}/safety-check`, member.token).send({}).expect(200);
    expect(check.body.warnings.map((w: any) => w.type)).toContain('ALLERGY');
    expect(check.body.disclaimer).toMatch(/not medical advice/);
    expect(check.body.source).toMatch(/openFDA/);

    const blocked = await api('post', `/medicines/${ids['Amoxil 250mg']}/use`, member.token).send({ amount: 1 }).expect(409);
    expect(blocked.body.code).toBe('SAFETY_WARNINGS');
    expect(blocked.body.warnings[0].type).toBe('ALLERGY');
    expect((await api('get', `/medicines/${ids['Amoxil 250mg']}`, member.token)).body.quantity).toBe(21);

    const ok = await api('post', `/medicines/${ids['Amoxil 250mg']}/use`, member.token)
      .send({ amount: 1, confirmWarnings: true }).expect(200);
    expect(ok.body.after).toBe(20);
    const hist = await api('get', `/medicines/${ids['Amoxil 250mg']}/history`, member.token).expect(200);
    expect(hist.body[0].details.personId).toBe(member.id);
    expect(hist.body[0].details.safetyWarningsConfirmed[0].type).toBe('ALLERGY');
  });

  it('DUPLICATE_INGREDIENT: same ingredient from another medicine taken recently', async () => {
    const check = await api('post', `/medicines/${ids['Augmentin 625mg']}/safety-check`, member.token).send({}).expect(200);
    const types = check.body.warnings.map((w: any) => w.type);
    expect(types).toContain('DUPLICATE_INGREDIENT');
    expect(types).toContain('ALLERGY');
  });

  it('INTERACTION: known interaction from the (mocked) public drug API', async () => {
    await api('post', `/medicines/${ids['Aspirin 75mg']}/use`, admin.token).send({ amount: 1 }).expect(200);
    const blocked = await api('post', `/medicines/${ids['Warfarin 5mg']}/use`, admin.token).send({ amount: 1 }).expect(409);
    expect(blocked.body.warnings.map((w: any) => w.type)).toContain('INTERACTION');
    expect(blocked.body.warnings.find((w: any) => w.type === 'INTERACTION').detail).toMatch(/bleeding/);
    const ok = await api('post', `/medicines/${ids['Warfarin 5mg']}/use`, admin.token)
      .send({ amount: 1, confirmWarnings: true }).expect(200);
    expect(ok.body.safetyWarnings.map((w: any) => w.type)).toContain('INTERACTION');
    expect(fakeDrugApi.checkInteractions).toHaveBeenCalled();
  });

  it('CHECK_UNAVAILABLE: API down is surfaced, never silently skipped', async () => {
    drugMode = 'unavailable';
    const blocked = await api('post', `/medicines/${ids['Metformin 500mg']}/use`, admin.token).send({ amount: 1 }).expect(409);
    expect(blocked.body.warnings.map((w: any) => w.type)).toContain('CHECK_UNAVAILABLE');
    await api('post', `/medicines/${ids['Metformin 500mg']}/use`, admin.token)
      .send({ amount: 1, confirmWarnings: true }).expect(200);
    drugMode = 'ok';
  });

  it('COURSE: create, Taken button uses use-a-dose, adherence + missed are derived', async () => {
    const bad = await api('post', '/courses', admin.token).send({
      medicineId: ids['Amoxil 250mg'], personId: member.id, doseAmount: 1, timesPerDay: 3,
      startDate: addDays(4), endDate: addDays(-2),
    }).expect(400);
    expect(bad.body.message).toMatch(/end date/);

    const created = await api('post', '/courses', admin.token).send({
      medicineId: ids['Amoxil 250mg'], personId: member.id, doseAmount: 1, timesPerDay: 3,
      startDate: addDays(-2), endDate: addDays(4), notes: 'After food',
    }).expect(201);
    expect(created.body.adherence.totalSlots).toBe(21);
    expect(created.body.slots).toHaveLength(21);
    expect(created.body.person.name).toBe('Bilal Member');
    const courseId = created.body.id;
    const before = (await api('get', `/medicines/${ids['Amoxil 250mg']}`, admin.token)).body.quantity;

    // Allergy warning applies to the Taken button too.
    await api('post', `/courses/${courseId}/taken`, member.token).send({}).expect(409);
    const taken = await api('post', `/courses/${courseId}/taken`, member.token)
      .send({ confirmWarnings: true }).expect(200);
    expect(taken.body.after).toBe(before - 1);
    expect(taken.body.course.adherence.takenSlots).toBe(1);
    expect(taken.body.course.adherence.missedSlots).toBeGreaterThan(0);

    const list = await api('get', '/courses', member.token).expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].medicine.name).toBe('Amoxil 250mg');

    const hist = await api('get', `/medicines/${ids['Amoxil 250mg']}/history`, admin.token).expect(200);
    expect(hist.body[0].details.courseId).toBe(courseId);

    await api('delete', `/courses/${courseId}`, admin.token).expect(200);
    expect((await api('get', '/courses', admin.token)).body).toHaveLength(0);
  });

  it('CSV export: endpoint, ingredient column and formula-injection protection', async () => {
    await api('post', '/medicines', admin.token).send({
      name: '=2+5+cmd', activeIngredient: '=evil', quantity: 3, unit: 'tablets',
      expiryDate: addDays(30), notes: ' @SUM(A1:A2)',
    }).expect(201);
    const csv = await api('get', '/medicines/export.csv', admin.token).expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.split('\n')[0]).toContain('Active ingredient');
    expect(csv.text).toContain('"\'=2+5+cmd"');
    expect(csv.text).toContain('"\'=evil"');
    expect(csv.text).toContain('"\' @SUM(A1:A2)"');
    expect(csv.text).not.toMatch(/^=2\+5/m);
  });
});
