import { ConfigService } from '@nestjs/config';
import { parseModelJson, ScanService } from '../src/medicines/scan.service';

const cfg = (env: Record<string, string>) => ({ get: (k: string, d?: string) => env[k] ?? d }) as unknown as ConfigService;
const okFetch = (text: string) => jest.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });

describe('parseModelJson (never trust the model blindly)', () => {
  it('accepts a clean answer', () => {
    expect(parseModelJson('{"name":"BioGaia ProTectis","expiryDate":"2028-03-31","quantity":10,"unit":"tablets"}'))
      .toEqual({ name: 'BioGaia ProTectis', activeIngredient: null, expiryDate: '2028-03-31', quantity: 10, unit: 'tablets' });
  });
  it('copes with code fences and chatter around the JSON', () => {
    expect(parseModelJson('Sure!\n```json\n{"name":"X","expiryDate":null,"quantity":null,"unit":null}\n```').name).toBe('X');
  });
  it('drops impossible dates, bad units and bad quantities instead of passing them on', () => {
    expect(parseModelJson('{"name":"X","expiryDate":"2027-02-31","quantity":-3,"unit":"gallons"}')).toEqual({ name: 'X', activeIngredient: null, expiryDate: null, quantity: null, unit: null });
    expect(parseModelJson('{"expiryDate":"1999-01-01","quantity":2.5}')).toMatchObject({ expiryDate: null, quantity: null });
  });
  it('accepts a clean active ingredient and drops a suspicious one', () => {
    expect(parseModelJson('{"name":"Panadol","activeIngredient":"Paracetamol"}').activeIngredient).toBe('paracetamol');
    expect(parseModelJson('{"name":"X","activeIngredient":"<script>"}').activeIngredient).toBeNull();
  });
  it('returns all-null for garbage', () => {
    expect(parseModelJson('I cannot read this')).toEqual({ name: null, activeIngredient: null, expiryDate: null, quantity: null, unit: null });
  });
});

describe('ScanService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is disabled (503) without an API key', async () => {
    await expect(new ScanService(cfg({})).scan('u1', 'AAAA', 'image/jpeg')).rejects.toMatchObject({ status: 503 });
  });
  it('sends the image + key and returns the validated result', async () => {
    const f = okFetch('{"name":"Panadol 500mg","expiryDate":"2027-08-31","quantity":20,"unit":"tablets"}');
    (global as any).fetch = f;
    const r = await new ScanService(cfg({ GEMINI_API_KEY: 'k' })).scan('u1', 'QUJD', 'image/jpeg');
    expect(r).toEqual({ name: 'Panadol 500mg', activeIngredient: null, expiryDate: '2027-08-31', quantity: 20, unit: 'tablets' });
    const [, init] = f.mock.calls[0];
    expect(f.mock.calls[0][0]).toContain('gemini-flash-latest:generateContent');
    expect(f.mock.calls[0][0]).not.toContain('key='); // key travels in a header only
    expect(init.headers['x-goog-api-key']).toBe('k');
    expect(JSON.parse(init.body).contents[0].parts[0]).toEqual({ inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } });
  });
  it('explains a missing model, a bad key and a busy free tier clearly', async () => {
    const svc = new ScanService(cfg({ GEMINI_API_KEY: 'k' }));
    const fail = (status: number, text = '') => { (global as any).fetch = jest.fn().mockResolvedValue({ ok: false, status, text: async () => text }); };
    fail(404); await expect(svc.scan('u3', 'QUJD', 'image/jpeg')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('GEMINI_MODEL') });
    fail(400, 'API key not valid'); await expect(svc.scan('u3', 'QUJD', 'image/jpeg')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('invalid') });
    fail(429); await expect(svc.scan('u3', 'QUJD', 'image/jpeg')).rejects.toMatchObject({ status: 429 });
  });
  it('says "took too long" on a timeout, and retries once on a network blip', async () => {
    const svc = new ScanService(cfg({ GEMINI_API_KEY: 'k' }));
    (global as any).fetch = jest.fn().mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    await expect(svc.scan('u4', 'QUJD', 'image/jpeg')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('too long') });
    expect((global as any).fetch).toHaveBeenCalledTimes(1); // a timeout is not retried: the user would wait twice as long

    const flaky = jest.fn().mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"name":"X"}' }] } }] }) });
    (global as any).fetch = flaky;
    await expect(svc.scan('u4', 'QUJD', 'image/jpeg')).resolves.toMatchObject({ name: 'X' });
    expect(flaky).toHaveBeenCalledTimes(2);

    (global as any).fetch = jest.fn().mockRejectedValue(new Error('fetch failed'));
    await expect(svc.scan('u4', 'QUJD', 'image/jpeg')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('did not respond') });
  });
  it('maps upstream failures to 502 and rate-limits to 429', async () => {
    (global as any).fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, text: async () => 'boom' });
    const svc = new ScanService(cfg({ GEMINI_API_KEY: 'k' }));
    await expect(svc.scan('u2', 'QUJD', 'image/png')).rejects.toMatchObject({ status: 502 });
    (global as any).fetch = okFetch('{}');
    for (let i = 0; i < 19; i++) await svc.scan('u2', 'QUJD', 'image/png'); // 1 failed + 19 = 20 used
    await expect(svc.scan('u2', 'QUJD', 'image/png')).rejects.toMatchObject({ status: 429 });
  });
});
