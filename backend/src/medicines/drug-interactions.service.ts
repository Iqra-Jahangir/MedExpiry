import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SAFETY_SOURCE, interactionMentions, normalizeIngredient } from '../common/safety-checks';

export interface InteractionCheck {
  status: 'ok' | 'unavailable';
  source: string;
  interactions: { ingredient: string; excerpt: string }[];
  /** Why the check could not run, when status is 'unavailable'. */
  reason?: string;
}

const DEFAULT_BASE = 'https://api.fda.gov/drug/label.json';
const TIMEOUT_MS = 4000;

/**
 * Known-interaction lookup against the public openFDA drug-label API
 * (no key required; OPENFDA_API_KEY is optional and only raises rate limits).
 * Kept behind this service so tests can mock it - the app must never depend on
 * the network to record a dose, so every failure is reported as
 * status:'unavailable' for the caller to surface, never thrown.
 */
@Injectable()
export class DrugInteractionsService {
  private log = new Logger(DrugInteractionsService.name);
  private labelCache = new Map<string, string>();

  constructor(private cfg: ConfigService) {}

  async checkInteractions(activeIngredient: string, otherIngredients: string[]): Promise<InteractionCheck> {
    const others = [...new Set(otherIngredients.map((o) => o.trim()).filter(Boolean))];
    if (!activeIngredient.trim() || !others.length) {
      return { status: 'ok', source: SAFETY_SOURCE, interactions: [] };
    }
    const label = await this.fetchLabelText(activeIngredient);
    if (label == null) {
      return {
        status: 'unavailable', source: SAFETY_SOURCE, interactions: [],
        reason: `No ${SAFETY_SOURCE} label could be checked for "${activeIngredient}" just now (the service may be unreachable, or the ingredient may not be listed).`,
      };
    }
    return { status: 'ok', source: SAFETY_SOURCE, interactions: interactionMentions(label, others) };
  }

  /** Returns the label's interaction text, or null when it cannot be obtained. */
  private async fetchLabelText(activeIngredient: string): Promise<string | null> {
    const key = normalizeIngredient(activeIngredient);
    const cached = this.labelCache.get(key);
    if (cached !== undefined) return cached;
    const base = this.cfg.get<string>('DRUG_API_BASE_URL', DEFAULT_BASE);
    const term = activeIngredient.trim().replace(/"/g, '');
    const search = `(openfda.generic_name:"${term}" OR openfda.substance_name:"${term}" OR openfda.brand_name:"${term}")`;
    const params = new URLSearchParams({ search, limit: '1' });
    const apiKey = this.cfg.get<string>('OPENFDA_API_KEY');
    if (apiKey) params.set('api_key', apiKey);
    try {
      const res = await fetch(`${base}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) {
        this.log.warn(`openFDA label lookup for "${term}" returned ${res.status}`);
        return null;
      }
      const body: any = await res.json();
      const result = body.results?.[0];
      if (!result) return null;
      const text = [...(result.drug_interactions ?? []), ...(result.warnings ?? [])].join('\n');
      this.labelCache.set(key, text);
      return text;
    } catch (e) {
      this.log.warn(`openFDA label lookup for "${term}" failed: ${(e as Error).message}`);
      return null;
    }
  }
}
