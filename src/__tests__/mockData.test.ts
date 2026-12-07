import { describe, expect, it } from 'vitest';
import { INITIAL_MOCK_DATA } from '../data/mockData';

describe('INITIAL_MOCK_DATA referential integrity', () => {
  const tagIds = new Set(INITIAL_MOCK_DATA.tags.map((t) => t.id));
  const subjectIds = new Set(INITIAL_MOCK_DATA.subjects.map((s) => s.id));
  const eventIds = new Set(INITIAL_MOCK_DATA.events.map((e) => e.id));
  const validMembers = new Set(['kari', 'emi']);

  it('uses strictly two members (kari and emi)', () => {
    for (const ev of INITIAL_MOCK_DATA.events) {
      expect(validMembers.has(ev.createdBy)).toBe(true);
      expect(validMembers.has(ev.updatedBy)).toBe(true);
    }
    for (const rev of INITIAL_MOCK_DATA.reviews) {
      expect(validMembers.has(rev.authorId)).toBe(true);
    }
  });

  it('keeps all linked IDs valid and ratings in half-star steps (1.0 to 5.0)', () => {
    for (const sub of INITIAL_MOCK_DATA.subjects) {
      if (sub.parentPlaceId) expect(subjectIds.has(sub.parentPlaceId)).toBe(true);
      for (const tid of sub.tagIds) expect(tagIds.has(tid)).toBe(true);
    }
    for (const ev of INITIAL_MOCK_DATA.events) {
      if (ev.placeId) expect(subjectIds.has(ev.placeId)).toBe(true);
      for (const tid of ev.tagIds) expect(tagIds.has(tid)).toBe(true);
    }
    for (const rev of INITIAL_MOCK_DATA.reviews) {
      if (rev.subjectId) expect(subjectIds.has(rev.subjectId)).toBe(true);
      if (rev.eventId) expect(eventIds.has(rev.eventId)).toBe(true);
      if (rev.rating !== undefined) {
        expect(rev.rating).toBeGreaterThanOrEqual(1);
        expect(rev.rating).toBeLessThanOrEqual(5);
        expect((rev.rating * 10) % 5).toBe(0);
      }
    }
  });

  it('supports undated Someday pending plans while keeping done memories dated', () => {
    const somedayPlans = INITIAL_MOCK_DATA.events.filter(
      (e) => e.status === 'pending' && !e.date
    );
    expect(somedayPlans.length).toBeGreaterThanOrEqual(1);
    for (const ev of INITIAL_MOCK_DATA.events) {
      if (ev.status === 'done') {
        expect(ev.date).toBeTruthy();
      }
    }
  });

  it('assigns valid categories to preferences and valid statuses to wishlist items', () => {
    const validCategories = new Set(['food', 'coffee', 'gifts', 'sizes', 'avoid', 'other']);
    const validStatuses = new Set(['pending', 'reserved', 'acquired']);
    for (const pref of INITIAL_MOCK_DATA.preferences) {
      expect(validCategories.has(pref.category ?? 'other')).toBe(true);
    }
    for (const wish of INITIAL_MOCK_DATA.wishlist) {
      expect(validStatuses.has(wish.status)).toBe(true);
    }
  });
});
