import type { EventRecord } from '../types/domain';

const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatDateObjLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns today's calendar date in the viewer's local timezone as YYYY-MM-DD.
 */
export function getTodayLocalDate(): string {
  return formatDateObjLocal(new Date());
}

/**
 * Returns a local YYYY-MM-DD date offset by `days` from today.
 */
export function getOffsetLocalDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatDateObjLocal(d);
}

/**
 * Returns the upcoming Saturday (or today if it is already Saturday/Sunday).
 */
export function getThisWeekendLocalDate(): string {
  const d = new Date();
  const dow = d.getDay(); // 0 = Sun, 6 = Sat
  if (dow === 6 || dow === 0) return formatDateObjLocal(d);
  const daysUntilSat = 6 - dow;
  d.setDate(d.getDate() + daysUntilSat);
  return formatDateObjLocal(d);
}

/**
 * Picks a meaningful throwback memory from done events:
 * prioritizes 1 year ago, 1 month ago, same day-of-month, or falls back to an older memory.
 */
export function findThrowbackMemory(
  doneEvents: EventRecord[]
): { event: EventRecord; label: string } | null {
  if (doneEvents.length === 0) return null;

  const now = new Date();
  const todayY = now.getFullYear();
  const todayM = now.getMonth() + 1;
  const todayD = now.getDate();

  for (const ev of doneEvents) {
    const [y, m, d] = ev.date.split('-').map(Number);
    if (!y || !m || !d) continue;
    if (m === todayM && d === todayD && y < todayY) {
      const years = todayY - y;
      return {
        event: ev,
        label: years === 1 ? '1 year ago today' : `${years} years ago today`,
      };
    }
  }

  for (const ev of doneEvents) {
    const [y, m, d] = ev.date.split('-').map(Number);
    if (!y || !m || !d) continue;
    const monthsDiff = (todayY - y) * 12 + (todayM - m);
    if (monthsDiff === 1 && Math.abs(d - todayD) <= 2) {
      return { event: ev, label: 'About a month ago' };
    }
  }

  // Fallback: pick a deterministic past memory (oldest or middle) if there are multiple memories
  if (doneEvents.length >= 2) {
    const oldest = doneEvents[doneEvents.length - 1];
    return { event: oldest, label: 'Memory throwback' };
  }

  return null;
}

/**
 * Formats an all-day YYYY-MM-DD calendar date without timezone shifting.
 */
export function formatCalendarDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const monthLabel = MONTHS_SHORT_EN[month - 1] ?? '';
  return `${monthLabel} ${day}, ${year}`;
}

/**
 * Formats HH:MM into 12-hour local display time.
 */
export function formatTimeOnly(timeStr?: string): string {
  if (!timeStr) return '';
  const [hRaw, mRaw] = timeStr.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return timeStr;
  const period = hRaw >= 12 ? 'PM' : 'AM';
  const hour12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  const minPad = String(mRaw).padStart(2, '0');
  return `${hour12}:${minPad} ${period}`;
}

/**
 * Formats an event's calendar date and optional HH:MM time in local display format.
 */
export function formatEventDateTime(dateStr: string, timeStr?: string): string {
  const base = formatCalendarDate(dateStr);
  if (!timeStr) return base;
  return `${base} · ${formatTimeOnly(timeStr)}`;
}

/**
 * Returns YYYY-MM grouping key for visual timeline month flags.
 */
export function getMonthYearKey(dateStr: string): string {
  if (!dateStr || dateStr.length < 7) return 'unknown';
  return dateStr.slice(0, 7);
}

/**
 * Formats YYYY-MM-DD into "November 2026" for timeline milestone flags.
 */
export function formatMonthYearFlag(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return dateStr;
  const [year, month] = parts;
  const monthLabel = MONTHS_FULL_EN[month - 1] ?? '';
  return `${monthLabel} ${year}`;
}

/**
 * Formats YYYY-MM-DD into concise "Nov 29" for timeline nodes.
 */
export function formatTimelineNodeDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [, month, day] = parts;
  const monthLabel = MONTHS_SHORT_EN[month - 1] ?? '';
  return `${monthLabel} ${day}`;
}

/**
 * Formats immutable audit timestamps (createdAt / updatedAt) in local timezone.
 */
export function formatAuditTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
