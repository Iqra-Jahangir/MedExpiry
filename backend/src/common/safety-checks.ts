/**
 * Pure safety-check helpers (Member 2 - Inventory & Audit): allergy matching,
 * duplicate-ingredient detection and interaction-text matching.
 * These only ever produce WARNINGS for a person to confirm - never a diagnosis.
 */

export type SafetyWarningType = 'ALLERGY' | 'DUPLICATE_INGREDIENT' | 'INTERACTION' | 'CHECK_UNAVAILABLE';
export interface SafetyWarning {
  type: SafetyWarningType;
  message: string;
  detail?: string;
}

export const SAFETY_SOURCE = 'openFDA drug labels (api.fda.gov)';
export const SAFETY_DISCLAIMER =
  'These checks are a reminder only and are not medical advice. They can miss things - always follow your doctor or pharmacist.';

export const normalizeIngredient = (v?: string | null) =>
  (v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

/**
 * Matches a person's free-text allergies ("Penicillin, sulfa drugs") against a
 * medicine's active ingredient and name. Deliberately simple substring matching:
 * a false warning the person can dismiss is safer than a missed allergy.
 */
export function allergyMatches(allergies: string | null | undefined, activeIngredient: string | null | undefined, medicineName: string): string[] {
  if (!allergies) return [];
  const ingredient = normalizeIngredient(activeIngredient);
  const name = normalizeIngredient(medicineName);
  const terms = allergies.split(/[,;\n]/).map((t) => t.trim()).filter(Boolean);
  return terms.filter((term) => {
    const t = normalizeIngredient(term);
    if (t.length < 3) return false;
    return (!!ingredient && (ingredient.includes(t) || t.includes(ingredient))) || name.includes(t);
  });
}

export interface RecentUse {
  medicineId: string;
  medicineName: string;
  activeIngredient: string | null;
  takenAt: Date;
}

/** Another medicine with the same active ingredient taken recently = possible double-up. */
export function duplicateIngredientUses(recent: RecentUse[], activeIngredient: string | null | undefined, medicineId: string): RecentUse[] {
  const ingredient = normalizeIngredient(activeIngredient);
  if (!ingredient) return [];
  return recent.filter((r) => r.medicineId !== medicineId && normalizeIngredient(r.activeIngredient) === ingredient);
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Finds mentions of other ingredients inside a drug label's interaction text. */
export function interactionMentions(labelText: string, otherIngredients: string[]): { ingredient: string; excerpt: string }[] {
  const out: { ingredient: string; excerpt: string }[] = [];
  for (const raw of otherIngredients) {
    const ingredient = normalizeIngredient(raw);
    if (ingredient.length < 3) continue;
    const re = new RegExp(`\\b${escapeRegExp(ingredient).replace(/\s+/g, '\\s+')}\\b`, 'i');
    const m = re.exec(labelText);
    if (!m) continue;
    const start = Math.max(0, m.index - 120);
    const excerpt = labelText.slice(start, m.index + m[0].length + 160).replace(/\s+/g, ' ').trim();
    out.push({ ingredient: raw, excerpt: `${start > 0 ? '…' : ''}${excerpt}…` });
  }
  return out;
}
