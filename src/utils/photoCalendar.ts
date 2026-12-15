import type { EventRecord, PhotoRecord, SubjectRecord } from '../types/domain';
import { getEventCalendarDate } from './dates';

export interface DayPhoto {
  photo: PhotoRecord;
  event?: EventRecord;
  subject?: SubjectRecord;
  sourceId: string;
  sourceType: 'event' | 'subject';
  sourceTitle: string;
}

export interface CalendarCell {
  /** YYYY-MM-DD */
  date: string;
  day: number;
  photos: DayPhoto[];
}

/** Year + zero-based month index, e.g. { year: 2026, month: 11 } for December 2026. */
export interface MonthCursor {
  year: number;
  month: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateKey(year: number, month: number, day: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

export function parseMonthKey(dateStr: string): MonthCursor | null {
  const match = /^(\d{4})-(\d{2})/.exec(dateStr);
  if (!match) return null;
  const month = Number(match[2]) - 1;
  if (month < 0 || month > 11) return null;
  return { year: Number(match[1]), month };
}

export function shiftMonth(cursor: MonthCursor, delta: number): MonthCursor {
  const total = cursor.year * 12 + cursor.month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function compareMonths(a: MonthCursor, b: MonthCursor): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

function getLocalDateKeyFromIso(iso: string | undefined): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return toDateKey(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Groups every event photo (and optional subject photos) by local calendar date,
 * newest source first within a day.
 */
export function groupPhotosByDate(
  events: EventRecord[],
  subjects: SubjectRecord[] = []
): Map<string, DayPhoto[]> {
  const byDate = new Map<string, DayPhoto[]>();
  const sortedEvents = [...events].sort((a, b) =>
    (b.startsAt ?? b.createdAt).localeCompare(a.startsAt ?? a.createdAt)
  );
  for (const event of sortedEvents) {
    if (!event.photos?.length) continue;
    const date = getEventCalendarDate(event);
    if (!date) continue;
    const list = byDate.get(date) ?? [];
    for (const photo of [...event.photos].sort((a, b) => a.sortOrder - b.sortOrder)) {
      list.push({
        photo,
        event,
        sourceId: `event:${event.id}`,
        sourceType: 'event',
        sourceTitle: event.title,
      });
    }
    byDate.set(date, list);
  }

  const sortedSubjects = [...subjects].sort((a, b) =>
    (b.date ?? b.createdAt).localeCompare(a.date ?? a.createdAt)
  );
  for (const subject of sortedSubjects) {
    if (!subject.photos?.length) continue;
    for (const photo of [...subject.photos].sort((a, b) => a.sortOrder - b.sortOrder)) {
      const date =
        (subject.date && /^\d{4}-\d{2}-\d{2}$/.test(subject.date) ? subject.date : '') ||
        getLocalDateKeyFromIso(photo.createdAt) ||
        getLocalDateKeyFromIso(subject.createdAt);
      if (!date) continue;
      const list = byDate.get(date) ?? [];
      list.push({
        photo,
        subject,
        sourceId: `subject:${subject.id}`,
        sourceType: 'subject',
        sourceTitle: subject.name,
      });
      byDate.set(date, list);
    }
  }

  return byDate;
}

/**
 * Builds a Sunday-first month grid. Leading blanks are `null` so the first day lands
 * under the right weekday; the grid is not padded at the end.
 */
export function buildMonthGrid(
  cursor: MonthCursor,
  photosByDate: Map<string, DayPhoto[]>
): Array<CalendarCell | null> {
  const firstWeekday = new Date(cursor.year, cursor.month, 1).getDay();
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const cells: Array<CalendarCell | null> = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    const date = toDateKey(cursor.year, cursor.month, day);
    cells.push({ date, day, photos: photosByDate.get(date) ?? [] });
  }
  return cells;
}

/** Sorted (oldest → newest) list of months that contain at least one photo. */
export function getPhotoMonths(photosByDate: Map<string, DayPhoto[]>): MonthCursor[] {
  return getMonthsWithEntries(photosByDate);
}

/** Sorted (oldest → newest) list of months that have at least one key in any of the maps. */
export function getMonthsWithEntries(...byDateMaps: Array<Map<string, unknown>>): MonthCursor[] {
  const seen = new Map<string, MonthCursor>();
  for (const byDate of byDateMaps) {
    for (const date of byDate.keys()) {
      const cursor = parseMonthKey(date);
      if (cursor) seen.set(`${cursor.year}-${cursor.month}`, cursor);
    }
  }
  return [...seen.values()].sort(compareMonths);
}

/** Stable `YYYY-MM` key for a month cursor (used for anchors and React keys). */
export function monthKey(cursor: MonthCursor): string {
  return `${cursor.year}-${pad(cursor.month + 1)}`;
}

/**
 * Groups completed memories that have no photos by local calendar date, so the album
 * can mark those days without inventing a photo for them.
 */
export function groupPhotolessMemoriesByDate(events: EventRecord[]): Map<string, EventRecord[]> {
  const byDate = new Map<string, EventRecord[]>();
  for (const event of events) {
    if (event.status !== 'done' || event.photos?.length) continue;
    const date = getEventCalendarDate(event);
    if (!date) continue;
    const list = byDate.get(date) ?? [];
    list.push(event);
    byDate.set(date, list);
  }
  return byDate;
}

/**
 * Months shown in the album, newest first: every month with photos or photo-less memories,
 * plus the current month so a memory can always be logged for today.
 */
export function getAlbumMonths(
  photosByDate: Map<string, DayPhoto[]>,
  memoriesByDate: Map<string, EventRecord[]>,
  currentMonth: MonthCursor
): MonthCursor[] {
  const months = getMonthsWithEntries(photosByDate, memoriesByDate);
  if (!months.some((m) => compareMonths(m, currentMonth) === 0)) months.push(currentMonth);
  return months.sort(compareMonths).reverse();
}
