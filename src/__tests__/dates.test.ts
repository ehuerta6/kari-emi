import { describe, expect, it } from 'vitest';
import {
  findThrowbackMemory,
  formatCalendarDate,
  formatEventDateTime,
  formatMonthYearFlag,
  formatTimeOnly,
  formatTimelineNodeDate,
  getMonthYearKey,
  getOffsetLocalDate,
  getThisWeekendLocalDate,
  getTodayLocalDate,
} from '../utils/dates';
import type { EventRecord } from '../types/domain';

describe('date utilities', () => {
  it('formats calendar dates without timezone drift', () => {
    expect(formatCalendarDate('2026-11-29')).toBe('Nov 29, 2026');
    expect(formatMonthYearFlag('2026-11-29')).toBe('November 2026');
    expect(formatTimelineNodeDate('2026-11-29')).toBe('Nov 29');
    expect(getMonthYearKey('2026-11-29')).toBe('2026-11');
  });

  it('formats 12-hour times and event date-time labels', () => {
    expect(formatTimeOnly('00:05')).toBe('12:05 AM');
    expect(formatTimeOnly('12:30')).toBe('12:30 PM');
    expect(formatTimeOnly('21:15')).toBe('9:15 PM');
    expect(formatEventDateTime('2026-11-29', '21:15')).toBe('Nov 29, 2026 · 9:15 PM');
    expect(formatEventDateTime('2026-11-29')).toBe('Nov 29, 2026');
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
