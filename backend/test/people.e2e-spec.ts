process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'medexpiry_test';
process.env.DB_SYNC = 'true';
process.env.DB_DROP_SCHEMA = 'true';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-test-secret-test-secret';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('Family members (people) - validation and household isolation', () => {
  let app: INestApplication;
  let admin: string;
  let member: string;
  let outsider: string; // admin of a different household
  let personId: string;
  let medId: string;
  const year = new Date().getUTCFullYear();

  const api = (method: 'get' | 'post' | 'patch' | 'delete', url: string, token?: string) => {
    const r = (request(app.getHttpServer()) as any)[method](`/api${url}`);
    return token ? r.set({ Authorization: `Bearer ${token}` }) : r;
  };
  const register = async (email: string, extra: object) =>
    (await api('post', '/auth/register').send({ name: 'Test User', email, password: 'Passw0rd@1', ...extra }).expect(201)).body.accessToken as string;
  const med = (extra: object) => ({ name: 'Syrup', quantity: 1, expiryDate: `${year + 2}-01-01`, ...extra });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    admin = await register('a@people.test', { mode: 'create', householdName: 'Family A' });
    const code = (await api('get', '/households/me', admin).expect(200)).body.inviteCode;
    member = await register('m@people.test', { mode: 'join', inviteCode: code });
    outsider = await register('b@people.test', { mode: 'create', householdName: 'Family B' });
  });
  afterAll(async () => { await app.close(); });

  it('a member can add a person; input is trimmed and repeated allergies dropped', async () => {
    const res = await api('post', '/people', member).send({ name: '  Zara ', birthYear: year - 8, allergies: [' Penicillin ', 'penicillin', '', 'Peanuts'] }).expect(201);
    expect(res.body).toMatchObject({ name: 'Zara', age: 8, allergies: ['Penicillin', 'Peanuts'] });
    personId = res.body.id;
  });

  it.each([
    ['missing name', { birthYear: 2000 }],
    ['blank name', { name: '   ', birthYear: 2000 }],
    ['long name', { name: 'x'.repeat(61), birthYear: 2000 }],
    ['missing birth year', { name: 'Ali' }],
    ['birth year before 1900', { name: 'Ali', birthYear: 1899 }],
    ['birth year in the future', { name: 'Ali', birthYear: year + 1 }],
    ['birth year as text', { name: 'Ali', birthYear: '2000' }],
    ['allergies not a list', { name: 'Ali', birthYear: 2000, allergies: 'dust' }],
    ['non-text allergy', { name: 'Ali', birthYear: 2000, allergies: [5] }],
    ['too many allergies', { name: 'Ali', birthYear: 2000, allergies: Array.from({ length: 31 }, (_, i) => `a${i}`) }],
    ['unknown field', { name: 'Ali', birthYear: 2000, householdId: '00000000-0000-0000-0000-000000000000' }],
  ])('rejects %s (400)', async (_label, body) => {
    await api('post', '/people', admin).send(body).expect(400);
  });

  it('rejects null on update (400) and requires login (401)', async () => {
    for (const body of [{ name: null }, { birthYear: null }, { allergies: null }])
      await api('patch', `/people/${personId}`, admin).send(body).expect(400);
    await api('get', '/people').expect(401);
  });

  it("another household cannot see, change, delete or use this household's people", async () => {
    expect((await api('get', '/people', outsider).expect(200)).body).toEqual([]);
    await api('get', `/people/${personId}`, outsider).expect(404);
    await api('patch', `/people/${personId}`, outsider).send({ name: 'Hacked' }).expect(404);
    await api('delete', `/people/${personId}`, outsider).expect(404);
    await api('post', '/medicines', outsider).send(med({ forPersonId: personId })).expect(400);
    const own = (await api('post', '/medicines', outsider).send(med({})).expect(201)).body.id;
    await api('patch', `/medicines/${own}`, outsider).send({ forPersonId: personId }).expect(400);
    expect((await api('get', `/people/${personId}`, admin).expect(200)).body.name).toBe('Zara');
  });

  it('a medicine can point to a person and follows a rename', async () => {
    const res = await api('post', '/medicines', member).send(med({ forPersonId: personId })).expect(201);
    expect(res.body).toMatchObject({ forPersonId: personId, forWhom: 'Zara' });
    medId = res.body.id;
    await api('patch', `/people/${personId}`, member).send({ name: 'Zara Khan' }).expect(200);
    expect((await api('get', `/medicines/${medId}`, admin).expect(200)).body.forWhom).toBe('Zara Khan');
  });

  it('typing other text removes the link; clearing the person clears the name', async () => {
    let res = await api('patch', `/medicines/${medId}`, admin).send({ forWhom: 'Everyone' }).expect(200);
    expect(res.body).toMatchObject({ forPersonId: null, forWhom: 'Everyone' });
    await api('patch', `/medicines/${medId}`, admin).send({ forPersonId: personId }).expect(200);
    res = await api('patch', `/medicines/${medId}`, admin).send({ forPersonId: null }).expect(200);
    expect(res.body).toMatchObject({ forPersonId: null, forWhom: null });
    await api('patch', `/medicines/${medId}`, admin).send({ forPersonId: personId }).expect(200);
  });

  it('dose safety checks use the person\'s allergies, within the household only', async () => {
    const id = (await api('post', '/medicines', admin).send(med({ name: 'Amoxil', activeIngredient: 'Penicillin', quantity: 5 })).expect(201)).body.id;
    const warned = await api('post', `/medicines/${id}/use`, admin).send({ personId }).expect(409);
    expect(warned.body.warnings[0].type).toBe('ALLERGY');
    const used = await api('post', `/medicines/${id}/use`, admin).send({ personId, confirmWarnings: true }).expect(200);
    expect(used.body.person).toMatchObject({ id: personId, name: 'Zara Khan' });
    const own = (await api('post', '/medicines', outsider).send(med({})).expect(201)).body.id;
    await api('post', `/medicines/${own}/use`, outsider).send({ personId }).expect(400);
  });

  it('a member can delete a person; the medicine stays and is unlinked', async () => {
    await api('delete', `/people/${personId}`, member).expect(200);
    const res = await api('get', `/medicines/${medId}`, admin).expect(200);
    expect(res.body).toMatchObject({ forPersonId: null, forWhom: 'Zara Khan' });
  });
});
