export const STATUS = {
  GOOD: { label: 'Good', icon: '✔', className: 'good' },
  EXPIRING: { label: 'Expiring soon', icon: '⏳', className: 'expiring' },
  EXPIRED: { label: 'Expired', icon: '⛔', className: 'expired' },
  LOW: { label: 'Low stock', icon: '⬇', className: 'low' },
};

export const STORAGE = {
  ROOM_TEMPERATURE: { label: 'Room temperature', icon: '🏠' },
  COOL_DRY_PLACE: { label: 'Cool, dry place', icon: '🗄️' },
  FRIDGE: { label: 'Fridge', icon: '❄️' },
  AWAY_FROM_LIGHT: { label: 'Away from light', icon: '🌑' },
};

export const ACTION_LABEL = {
  HOUSEHOLD_CREATE: 'Created the household', HOUSEHOLD_UPDATE: 'Renamed the household', MEMBER_JOIN: 'Joined the household',
  MEMBER_REMOVE: 'Removed a member', MEMBER_ROLE_CHANGE: 'Changed a member role', INVITE_REGENERATE: 'Made a new invite code',
  PERSON_CREATE: 'Added family member', PERSON_UPDATE: 'Edited family member', PERSON_DELETE: 'Deleted family member',
  MEDICINE_CREATE: 'Added medicine', MEDICINE_UPDATE: 'Edited medicine', MEDICINE_DELETE: 'Deleted medicine',
  MEDICINE_USE: 'Used a dose', COURSE_CREATE: 'Started a dose course', COURSE_DELETE: 'Deleted a dose course', MEDICINE_REFILL: 'Refilled', MEDICINE_OPEN: 'Marked as opened', CATEGORY_CREATE: 'Added category', CATEGORY_DELETE: 'Deleted category',
  REMINDER_UPDATE: 'Changed reminder settings',
};

export function daysText(daysLeft) {
  if (daysLeft < 0) return `Expired ${Math.abs(daysLeft)} day${daysLeft === -1 ? '' : 's'} ago`;
  if (daysLeft === 0) return 'Expires today';
  if (daysLeft === 1) return 'Expires tomorrow';
  if (daysLeft < 60) return `Expires in ${daysLeft} days`;
  return `Expires in ${Math.round(daysLeft / 30)} months`;
}

export const formatDate = (iso) => (iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const formatDateTime = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function timeAgo(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  return `${Math.round(mins / 1440)} d ago`;
}

/** Turns any API/network error into a friendly sentence (plus field messages when the server sent them). */
export function errorMessage(err) {
  if (!err.response) return 'Cannot reach the server. Check your connection and try again.';
  const { message, errors } = err.response.data || {};
  return errors?.length ? `${message} ${errors.join('. ')}.` : message || 'Something went wrong.';
}

export function isRealDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function addDaysIso(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Preview helper matching the backend effective-expiry rule. */
export function computeEffectiveExpiry(expiryDate, openedOn, useWithinDays) {
  const days = Number(useWithinDays);
  if (isRealDate(openedOn || '') && Number.isInteger(days) && days >= 1) {
    const openedExpiry = addDaysIso(openedOn, days);
    if (!isRealDate(expiryDate || '') || openedExpiry < expiryDate) {
      return { effectiveExpiryDate: openedExpiry, openedExpiryDate: openedExpiry, expiredDueToOpening: true };
    }
    return { effectiveExpiryDate: expiryDate, openedExpiryDate: openedExpiry, expiredDueToOpening: false };
  }
  return { effectiveExpiryDate: expiryDate || '', openedExpiryDate: null, expiredDueToOpening: false };
}

export const todayIso = () => new Date().toISOString().slice(0, 10);
