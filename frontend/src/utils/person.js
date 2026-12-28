/** Small helpers for showing family members (people without an account). */
export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Child under 13, teen 13-17, adult 18-64, older adult 65+ (same bands as the server). */
export function ageGroupOf(age) {
  if (age == null || Number.isNaN(age)) return null;
  return age < 13 ? 'child' : age < 18 ? 'teen' : age < 65 ? 'adult' : 'senior';
}
export const AGE_GROUP_LABEL = { child: 'Child', teen: 'Teen', adult: 'Adult', senior: 'Older adult' };
export const ageLabel = (age) => (age == null ? 'Age not set' : `${age} year${age === 1 ? '' : 's'} old`);
