import { BadGatewayException, HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const SCAN_UNITS = ['tablets', 'capsules', 'ml', 'bottle', 'tube', 'sachets', 'drops', 'patches', 'pieces'];
export interface ScanResult { name: string | null; activeIngredient: string | null; expiryDate: string | null; quantity: number | null; unit: string | null }

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-flash-latest'; // Google's alias for the newest Flash model; override with GEMINI_MODEL
const TIMEOUT_MS = 50_000; // under the 60 s the browser waits, so the user always gets an answer from us
const MAX_SCANS_PER_HOUR = 20; // protects the free-tier quota: one household member cannot spam the endpoint

const PROMPT = `You read photos of medicine packaging (boxes, strips, bottles) for a home medicine-cabinet app.
Return ONLY a JSON object, no other text, with exactly these keys:
{"name": string|null, "activeIngredient": string|null, "expiryDate": string|null, "quantity": number|null, "unit": string|null}

Rules:
- activeIngredient: the generic/active ingredient printed on the pack (e.g. "paracetamol", "amoxicillin"), without strength. Null if not printed.
- name: brand name plus strength if printed (e.g. "Panadol 500mg", "BioGaia ProTectis"). Not the manufacturer slogan or the flavour.
- expiryDate: the EXPIRY date only (labelled EXP / Expiry / Use by). NEVER the manufacturing date (MFG / Mfd). Format YYYY-MM-DD. If only month and year are printed, use the LAST day of that month. Two-digit years are 20xx.
- quantity: how many units are in the pack (e.g. "10 tablets" -> 10), as an integer.
- unit: one of ${SCAN_UNITS.join(', ')}.
- Use null for anything you cannot read clearly. Never guess a date.`;

/** Validates what the model said: we never trust it blindly because the result pre-fills a medical record. */
export function parseModelJson(text: string): ScanResult {
  const empty: ScanResult = { name: null, activeIngredient: null, expiryDate: null, quantity: null, unit: null };
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return empty;
  let raw: any;
  try { raw = JSON.parse(text.slice(start, end + 1)); } catch { return empty; }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : null;
  const activeIngredient = typeof raw.activeIngredient === 'string' && /^[a-zA-Z][a-zA-Z \-]{1,98}$/.test(raw.activeIngredient.trim()) ? raw.activeIngredient.trim().toLowerCase() : null;
  let expiryDate: string | null = null;
  if (typeof raw.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.expiryDate)) {
    const d = new Date(raw.expiryDate + 'T00:00:00Z');
    const y = d.getUTCFullYear();
    if (!isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw.expiryDate && y >= 2000 && y <= 2100) expiryDate = raw.expiryDate;
  }
  const q = Number(raw.quantity);
  const quantity = Number.isInteger(q) && q >= 0 && q <= 9999 && raw.quantity !== null ? q : null;
  const unit = typeof raw.unit === 'string' && SCAN_UNITS.includes(raw.unit.toLowerCase()) ? raw.unit.toLowerCase() : null;
  return { name, activeIngredient, expiryDate, quantity, unit };
}

@Injectable()
export class ScanService {
  private log = new Logger(ScanService.name);
  private hits = new Map<string, number[]>();
  constructor(private cfg: ConfigService) {}

  private throttle(userId: string) {
    const now = Date.now();
    const recent = (this.hits.get(userId) ?? []).filter((t) => now - t < 3600_000);
    if (recent.length >= MAX_SCANS_PER_HOUR) throw new HttpException('Too many scans this hour. Please try again later or type the details in.', HttpStatus.TOO_MANY_REQUESTS);
    recent.push(now);
    this.hits.set(userId, recent);
  }

  async scan(userId: string, imageBase64: string, mediaType: string): Promise<ScanResult> {
    const apiKey = this.cfg.get<string>('GEMINI_API_KEY');
    if (!apiKey) throw new ServiceUnavailableException('Photo scanning is not set up on this server (GEMINI_API_KEY is missing).');
    this.throttle(userId);

    const model = this.cfg.get<string>('GEMINI_MODEL', DEFAULT_MODEL);
    const url = `${API_BASE}/${encodeURIComponent(model)}:generateContent`;
    const init = () => ({
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey }, // key in a header, never in the URL (URLs get logged)
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: mediaType, data: imageBase64 } }, { text: PROMPT }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: 2048 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let res: Response | undefined;
    for (let attempt = 1; attempt <= 2 && !res; attempt++) { // one retry for a brief network hiccup
      try {
        res = await fetch(url, init());
      } catch (e) {
        const err = e as Error & { cause?: { code?: string } };
        this.log.warn(`Scan request failed (attempt ${attempt}): ${err.name}: ${err.message}${err.cause?.code ? ` [${err.cause.code}]` : ''}`);
        if (err.name === 'TimeoutError' || err.name === 'AbortError') {
          throw new BadGatewayException('Reading the photo took too long. Try a closer, sharper, well-lit photo of the printed text, or type the details in.');
        }
        if (attempt === 2) throw new BadGatewayException('The scanning service did not respond. Check the server\'s internet connection and try again.');
      }
    }
    if (!res!.ok) {
      const detail = (await res!.text()).slice(0, 300); // never log the key or the image
      this.log.warn(`Scan API returned ${res!.status}: ${detail}`);
      if (res!.status === 429) throw new HttpException('The scanning service is busy (free-tier limit). Wait a minute and try again, or type the details in.', HttpStatus.TOO_MANY_REQUESTS);
      if (res!.status === 404) throw new BadGatewayException(`Scanning model "${model}" was not found. Set GEMINI_MODEL in the server .env to a current model name.`);
      if (res!.status === 401 || res!.status === 403 || /API key/i.test(detail)) throw new BadGatewayException('The scanning key on the server is invalid.');
      throw new BadGatewayException('The scanning service could not process the photo.');
    }
    const body: any = await res!.json();
    const parts: any[] = body.candidates?.[0]?.content?.parts ?? [];
    return parseModelJson(parts.map((p) => p.text ?? '').join(''));
  }
}
