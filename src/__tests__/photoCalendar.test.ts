import { describe, expect, it } from 'vitest';
import type { EventRecord, PhotoRecord } from '../types/domain';
import {
  buildMonthGrid,
  getAlbumMonths,
  getPhotoMonths,
  groupPhotolessMemoriesByDate,
  groupPhotosByDate,
  monthKey,
  shiftMonth,
} from '../utils/photoCalendar';

const photo = (id: string, sortOrder = 0): PhotoRecord => ({
  id,
  entityType: 'event',
  entityId: 'x',
  storagePath: `p/${id}.jpg`,
  url: `https://example.test/${id}.jpg`,
  sortOrder,
  createdBy: 'kari',
  createdAt: '2026-01-01T00:00:00Z',
});

const event = (id: string, date: string | undefined, photos: PhotoRecord[]): EventRecord => ({
  id,
  title: id,
  status: 'done',
  date,
  photos,
  tagIds: [],
  createdBy: 'kari',
  updatedBy: 'kari',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

describe('photoCalendar', () => {
  it('groups photos by event date and skips undated or photo-less events', () => {
    const map = groupPhotosByDate([
      event('a', '2022-09-08', [photo('p2', 1), photo('p1', 0)]),
      event('b', '2022-09-09', []),
      event('c', undefined, [photo('p3')]),
    ]);
    expect([...map.keys()]).toEqual(['2022-09-08']);
    expect(map.get('2022-09-08')?.map((d) => d.photo.id)).toEqual(['p1', 'p2']);
  });

  it('builds a Sunday-first grid with leading blanks', () => {
    // September 1, 2022 was a Thursday → 4 leading blanks.
    const grid = buildMonthGrid({ year: 2022, month: 8 }, new Map());
    expect(grid.slice(0, 4)).toEqual([null, null, null, null]);
    expect(grid[4]).toMatchObject({ date: '2022-09-01', day: 1 });
    expect(grid.filter(Boolean)).toHaveLength(30);
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
  });

  it('lists photo months oldest to newest', () => {
    const map = groupPhotosByDate([
      event('a', '2026-03-02', [photo('p1')]),
      event('b', '2025-12-30', [photo('p2')]),
      event('c', '2026-03-20', [photo('p3')]),
    ]);
    expect(getPhotoMonths(map)).toEqual([
      { year: 2025, month: 11 },
      { year: 2026, month: 2 },
    ]);
  });

  it('marks only completed, dated memories that have no photos', () => {
    const map = groupPhotolessMemoriesByDate([
      event('done-no-photo', '2026-11-02', []),
      event('done-with-photo', '2026-11-03', [photo('p1')]),
      { ...event('pending-plan', '2026-11-04', []), status: 'pending' },
      event('undated', undefined, []),
    ]);
    expect([...map.keys()]).toEqual(['2026-11-02']);
    expect(map.get('2026-11-02')?.map((e) => e.id)).toEqual(['done-no-photo']);
  });

  it('lists album months newest first and always includes the current month', () => {
    const photos = groupPhotosByDate([event('a', '2026-10-05', [photo('p1')])]);
    const memories = groupPhotolessMemoriesByDate([event('b', '2026-08-20', [])]);
    const months = getAlbumMonths(photos, memories, { year: 2026, month: 11 });
    expect(months.map(monthKey)).toEqual(['2026-12', '2026-10', '2026-08']);
  });

  it('does not duplicate the current month when it already has entries', () => {
    const photos = groupPhotosByDate([event('a', '2026-12-01', [photo('p1')])]);
    const months = getAlbumMonths(photos, new Map(), { year: 2026, month: 11 });
    expect(months.map(monthKey)).toEqual(['2026-12']);
  });
});
