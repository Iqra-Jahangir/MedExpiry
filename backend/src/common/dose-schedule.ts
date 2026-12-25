import { addDaysIso } from './medicine-status';

/**
 * Dose-course schedule + adherence logic (Member 2 - Inventory & Audit).
 * Pure functions, no database: the same rules drive the API view and the tests.
 * Times are nominal UTC clock times, matching the app's UTC date handling.
 */

export interface CourseLike {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD, inclusive
  timesPerDay: number;
  doseAmount: number;
}

/** Nominal dose times spread through the waking day. */
export const SLOT_TIMES: Record<number, string[]> = {
  1: ['08:00'],
  2: ['08:00', '20:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['08:00', '12:00', '16:00', '20:00'],
  5: ['08:00', '11:00', '14:00', '17:00', '20:00'],
  6: ['08:00', '10:30', '13:00', '15:30', '18:00', '20:30'],
};

export interface DoseSlot {
  date: string;
  time: string;
  slotAt: string; // ISO timestamp (UTC)
  index: number; // 0-based position in the whole course
}

/** Every scheduled dose from startDate to endDate inclusive, in order. */
export function generateSchedule(course: Pick<CourseLike, 'startDate' | 'endDate' | 'timesPerDay'>): DoseSlot[] {
  const times = SLOT_TIMES[course.timesPerDay];
  if (!times) throw new Error(`timesPerDay must be between 1 and 6, got ${course.timesPerDay}`);
  const slots: DoseSlot[] = [];
  for (let date = course.startDate; date <= course.endDate; date = addDaysIso(date, 1)) {
    for (const time of times) {
      slots.push({ date, time, slotAt: `${date}T${time}:00.000Z`, index: slots.length });
    }
  }
  return slots;
}

/** A dose taken up to this long before its slot still counts for that slot. */
export const EARLY_GRACE_MS = 6 * 3600_000;

export type SlotStatus = 'TAKEN' | 'MISSED' | 'DUE' | 'UPCOMING';
export interface SlotView extends DoseSlot { status: SlotStatus; takenAt: string | null }

export interface Adherence {
  status: 'UPCOMING' | 'ACTIVE' | 'ENDED';
  totalSlots: number;
  dueSlots: number;
  takenSlots: number;
  missedSlots: number;
  /** taken/due as a whole percent, or null when nothing was due yet. */
  adherencePct: number | null;
  currentStreakDays: number;
  longestStreakDays: number;
  extraDoses: number;
  nextSlot: DoseSlot | null;
  missed: DoseSlot[];
  leftoverNote: string | null;
}

/**
 * Matches taken-dose timestamps to scheduled slots (earliest unfilled slot first,
 * allowing a dose up to EARLY_GRACE_MS early) and derives missed doses + streaks.
 * A slot is MISSED once its time has passed unfilled; a slot due within the last
 * hour is DUE (still reasonable to take now) rather than already missed.
 */
export function computeAdherence(
  course: CourseLike,
  takenAts: Date[],
  now = new Date(),
  stock?: { quantity: number; unit: string; medicineName: string },
): { adherence: Adherence; slots: SlotView[] } {
  const schedule = generateSchedule(course);
  const taken = [...takenAts].sort((a, b) => a.getTime() - b.getTime());
  const filledAt = new Map<number, Date>();
  let extraDoses = 0;
  for (const at of taken) {
    const slot = schedule.find((s) => !filledAt.has(s.index) && new Date(s.slotAt).getTime() <= at.getTime() + EARLY_GRACE_MS);
    if (slot) filledAt.set(slot.index, at);
    else extraDoses++;
  }

  const nowMs = now.getTime();
  const slots: SlotView[] = schedule.map((s) => {
    const at = filledAt.get(s.index);
    const slotMs = new Date(s.slotAt).getTime();
    const status: SlotStatus = at ? 'TAKEN' : slotMs > nowMs ? 'UPCOMING' : nowMs - slotMs <= 3600_000 ? 'DUE' : 'MISSED';
    return { ...s, status, takenAt: at ? at.toISOString() : null };
  });

  const due = slots.filter((s) => new Date(s.slotAt).getTime() <= nowMs);
  const takenDue = due.filter((s) => s.status === 'TAKEN').length;
  const missed = slots.filter((s) => s.status === 'MISSED');

  // Streaks count whole days on which every scheduled dose was taken.
  const byDay = new Map<string, SlotView[]>();
  for (const s of slots) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
  const days = [...byDay.keys()].sort();
  const complete = (d: string) => !!byDay.get(d)?.every((s) => s.status === 'TAKEN');
  let longest = 0, run = 0;
  for (const d of days) { run = complete(d) ? run + 1 : 0; longest = Math.max(longest, run); }
  const today = now.toISOString().slice(0, 10);
  let current = 0;
  for (let d = complete(today) ? today : addDaysIso(today, -1); byDay.has(d) && complete(d); d = addDaysIso(d, -1)) current++;

  const status = today < course.startDate ? 'UPCOMING' : today > course.endDate ? 'ENDED' : 'ACTIVE';
  const leftoverNote =
    status === 'ENDED' && stock && stock.quantity > 0
      ? `Course ended on ${course.endDate} with ${stock.quantity} ${stock.unit} of ${stock.medicineName} left over. ` +
        `Do not keep taking it or share it without medical advice - ask a pharmacist about safe disposal or keeping it for a future prescription.`
      : null;

  return {
    slots,
    adherence: {
      status,
      totalSlots: slots.length,
      dueSlots: due.length,
      takenSlots: filledAt.size,
      missedSlots: missed.length,
      adherencePct: due.length ? Math.round((takenDue / due.length) * 100) : null,
      currentStreakDays: current,
      longestStreakDays: longest,
      extraDoses,
      nextSlot: slots.find((s) => s.status === 'UPCOMING' || s.status === 'DUE') ?? null,
      missed: missed.map(({ date, time, slotAt, index }) => ({ date, time, slotAt, index })),
      leftoverNote,
    },
  };
}
