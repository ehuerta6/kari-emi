import { describe, expect, it } from 'vitest';
import {
  findThrowbackMemory,
  formatCalendarDate,
  formatEventDateTime,
  formatInstantTimeLocal,
  formatMonthYearFlag,
  formatTimelineNodeDate,
  getMonthYearKey,
  getEventCalendarDate,
  getEditedEventStartsAt,
  getOffsetLocalDate,
  getThisWeekendLocalDate,
  getTodayLocalDate,
  instantToLocalTimeInput,
  localDateTimeToInstant,
} from '../utils/dates';
import type { EventRecord } from '../types/domain';

describe('date utilities', () => {
  it('formats calendar dates without timezone drift', () => {
    expect(formatCalendarDate('2026-11-29')).toBe('Nov 29, 2026');
    expect(formatMonthYearFlag('2026-11-29')).toBe('November 2026');
    expect(formatTimelineNodeDate('2026-11-29')).toBe('Nov 29');
    expect(getMonthYearKey('2026-11-29')).toBe('2026-11');
  });

  it('converts local date+time to UTC instant and back to local time', () => {
    const instant = localDateTimeToInstant('2026-11-29', '21:15');
    expect(instant).toBeDefined();
    expect(instant).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(instantToLocalTimeInput(instant)).toBe('21:15');

    const localTimeLabel = formatInstantTimeLocal(instant);
    expect(localTimeLabel).toMatch(/9:15\s*PM/i);

    const formatted = formatEventDateTime('2026-11-29', instant);
    expect(formatted).toContain('Nov 29, 2026');
    expect(formatted).toMatch(/9:15\s*PM/i);

    expect(formatEventDateTime('2026-11-29')).toBe('Nov 29, 2026');
    expect(formatEventDateTime(undefined)).toBe('Someday');
    expect(getEventCalendarDate({ date: undefined })).toBe('');
    expect(formatInstantTimeLocal(undefined)).toBe('');
  });

  it('keeps the instant on unrelated edits when the local calendar day differs', () => {
    const instant = localDateTimeToInstant('2026-12-01', '00:15')!;
    const event = { date: '2026-11-30', startsAt: instant };
    expect(getEventCalendarDate(event)).toBe('2026-12-01');
    expect(getEditedEventStartsAt('2026-12-01', '00:15', event)).toBe(instant);
    expect(getEditedEventStartsAt('2026-12-02', '00:15', event)).not.toBe(instant);
    expect(getEditedEventStartsAt('2026-12-01', '', event)).toBeUndefined();
    expect(getEventCalendarDate({ date: '2026-11-30' })).toBe('2026-11-30');
  });

  it('computes valid YYYY-MM-DD strings for quick picks', () => {
    const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
    expect(getTodayLocalDate()).toMatch(isoDateRe);
    expect(getOffsetLocalDate(1)).toMatch(isoDateRe);
    expect(getThisWeekendLocalDate()).toMatch(isoDateRe);
  });

  it('returns null throwback when empty and picks a memory when available', () => {
    expect(findThrowbackMemory([])).toBeNull();

    const makeEvent = (id: string, date: string): EventRecord => ({
      id,
      title: `Memory ${id}`,
      status: 'done',
      date,
      tagIds: [],
      createdBy: 'kari',
      updatedBy: 'kari',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    const result = findThrowbackMemory([
      makeEvent('a', '2026-11-29'),
      makeEvent('b', '2026-08-10'),
    ]);
    expect(result).not.toBeNull();
    expect(result?.event.id).toBe('b');
  });
});
