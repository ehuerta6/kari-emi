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
 * Converts a local YYYY-MM-DD date and HH:MM time into an ISO-8601 UTC instant
 * so timed events convert cleanly across viewer timezones.
 */
export function localDateTimeToInstant(dateStr: string, timeStr: string): string | undefined {
  if (!dateStr || !timeStr) return undefined;
  const dateParts = dateStr.split('-').map(Number);
  const timeParts = timeStr.split(':').map(Number);
  if (dateParts.length !== 3 || timeParts.length < 2) return undefined;
  const [y, m, d] = dateParts;
  const [h, min] = timeParts;
  if ([y, m, d, h, min].some(Number.isNaN)) return undefined;
  const local = new Date(y, m - 1, d, h, min, 0, 0);
  if (Number.isNaN(local.getTime())) return undefined;
  return local.toISOString();
}

/**
 * Extracts local HH:MM from a stored UTC instant for pre-filling `<input type="time">`.
 */
export function instantToLocalTimeInput(startsAt?: string): string {
  if (!startsAt) return '';
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return '';
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/** Calendar day the viewer sees. Returns empty string for undated "Someday" plans. */
export function getEventCalendarDate(event: Pick<EventRecord, 'date' | 'startsAt'>): string {
  if (!event.startsAt) return event.date ?? '';
  const instant = new Date(event.startsAt);
  return Number.isNaN(instant.getTime()) ? (event.date ?? '') : formatDateObjLocal(instant);
}

export function getEditedEventStartsAt(
  date: string,
  time: string,
  existing?: Pick<EventRecord, 'date' | 'startsAt'>
): string | undefined {
  if (!date || !time) return undefined;
  if (
    existing?.startsAt &&
    date === getEventCalendarDate(existing) &&
    time === instantToLocalTimeInput(existing.startsAt)
  ) {
    return existing.startsAt;
  }
  return localDateTimeToInstant(date, time);
}

/**
 * Formats a UTC instant's time in the viewer's local device timezone (e.g. "9:15 PM").
 */
export function formatInstantTimeLocal(startsAt?: string): string {
  if (!startsAt) return '';
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Picks a meaningful throwback memory from done events:
 * prioritizes 1 year ago, 1 month ago, or falls back to an older memory.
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
    const cal = getEventCalendarDate(ev);
    if (!cal) continue;
    const [y, m, d] = cal.split('-').map(Number);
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
    const cal = getEventCalendarDate(ev);
    if (!cal) continue;
    const [y, m, d] = cal.split('-').map(Number);
    if (!y || !m || !d) continue;
    const monthsDiff = (todayY - y) * 12 + (todayM - m);
    if (monthsDiff === 1 && Math.abs(d - todayD) <= 2) {
      return { event: ev, label: 'About a month ago' };
    }
  }

  if (doneEvents.length >= 2) {
    const oldest = doneEvents[doneEvents.length - 1];
    return { event: oldest, label: 'Memory throwback' };
  }

  return null;
}

/**
 * Formats an all-day YYYY-MM-DD calendar date without timezone shifting.
 */
export function formatCalendarDate(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const monthLabel = MONTHS_SHORT_EN[month - 1] ?? '';
  return `${monthLabel} ${day}, ${year}`;
}

/**
 * Formats an event's date & optional instant:
 * - If `startsAt` (UTC instant) is set, displays both date and time in the viewer's device timezone.
 * - If all-day (`startsAt` omitted) and `dateStr` is set, displays the calendar date without timezone conversion.
 * - If undated (`dateStr` omitted), returns "Someday".
 */
export function formatEventDateTime(dateStr?: string, startsAt?: string): string {
  if (startsAt) {
    const d = new Date(startsAt);
    if (!Number.isNaN(d.getTime())) {
      const localDate = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const localTime = d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      return `${localDate} · ${localTime}`;
    }
  }
  if (!dateStr) return 'Someday';
  return formatCalendarDate(dateStr);
}

/**
 * Returns YYYY-MM grouping key for visual timeline month flags.
 */
export function getMonthYearKey(dateStr?: string): string {
  if (!dateStr || dateStr.length < 7) return 'unknown';
  return dateStr.slice(0, 7);
}

/**
 * Formats YYYY-MM-DD into "November 2026" for timeline milestone flags.
 */
export function formatMonthYearFlag(dateStr?: string): string {
  if (!dateStr) return 'Undated';
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return dateStr;
  const [year, month] = parts;
  const monthLabel = MONTHS_FULL_EN[month - 1] ?? '';
  return `${monthLabel} ${year}`;
}

/**
 * Formats YYYY-MM-DD (or local date of a timed instant) into concise "Nov 29" for timeline nodes.
 */
export function formatTimelineNodeDate(dateStr?: string, startsAt?: string): string {
  if (startsAt) {
    const d = new Date(startsAt);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  }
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
