import type { EventRecord, PhotoRecord } from '../types/domain';
import { getEventCalendarDate } from './dates';

export interface DayPhoto {
  photo: PhotoRecord;
  event: EventRecord;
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

/** Groups every event photo by the event's local calendar date, newest event first within a day. */
export function groupPhotosByDate(events: EventRecord[]): Map<string, DayPhoto[]> {
  const byDate = new Map<string, DayPhoto[]>();
  const sorted = [...events].sort((a, b) =>
    (b.startsAt ?? b.createdAt).localeCompare(a.startsAt ?? a.createdAt)
  );
  for (const event of sorted) {
    if (!event.photos?.length) continue;
    const date = getEventCalendarDate(event);
    if (!date) continue;
    const list = byDate.get(date) ?? [];
    for (const photo of [...event.photos].sort((a, b) => a.sortOrder - b.sortOrder)) {
      list.push({ photo, event });
    }
    byDate.set(date, list);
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
  const seen = new Map<string, MonthCursor>();
  for (const date of photosByDate.keys()) {
    const cursor = parseMonthKey(date);
    if (cursor) seen.set(`${cursor.year}-${cursor.month}`, cursor);
  }
  return [...seen.values()].sort(compareMonths);
}
