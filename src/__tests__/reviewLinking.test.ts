import { describe, expect, it } from 'vitest';
import type { EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';
import {
  findExactSubjectMatches,
  getMemberAverageRating,
  groupSideBySideReviews,
  normalizeSubjectMatchKey,
  pairGroupVisitRows,
  resolveUnambiguousSubjectMatch,
} from '../utils/reviewLinking';

const audit = {
  createdBy: 'kari' as const,
  updatedBy: 'kari' as const,
  createdAt: '2026-12-07T00:00:00.000Z',
  updatedAt: '2026-12-07T00:00:00.000Z',
};

const texasRoadhouse: SubjectRecord = {
  id: 'sub-tr',
  name: 'Texas Roadhouse',
  kind: 'place',
  tryStatus: 'tried',
  tagIds: [],
  ...audit,
};

const otherBakery: SubjectRecord = {
  id: 'sub-bakery',
  name: 'La Panadería',
  kind: 'place',
  tryStatus: 'tried',
  tagIds: [],
  ...audit,
};

const panecitosTr: SubjectRecord = {
  id: 'sub-panecitos-tr',
  name: 'Panecitos',
  kind: 'menu_item',
  parentPlaceId: 'sub-tr',
  tryStatus: 'tried',
  tagIds: [],
  ...audit,
};

const panecitosBakery: SubjectRecord = {
  id: 'sub-panecitos-bakery',
  name: 'Panecitos',
  kind: 'menu_item',
  parentPlaceId: 'sub-bakery',
  tryStatus: 'tried',
  tagIds: [],
  ...audit,
};

describe('reviewLinking', () => {
  it('normalizes whitespace and case for matching', () => {
    expect(normalizeSubjectMatchKey('  Panecitos  ')).toBe('panecitos');
    expect(normalizeSubjectMatchKey('Sirloin   Steak')).toBe('sirloin steak');
  });

  it('suggests a unique item without treating it as a saved link', () => {
    const subjects = [texasRoadhouse, panecitosTr];
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const eventMap = new Map<string, EventRecord>();

    const emiReview: ReviewRecord = {
      id: 'rev-emi',
      authorId: 'emi',
      subjectId: 'sub-panecitos-tr',
      subjectName: 'Panecitos',
      rating: 5,
      text: 'Muy buenos',
      date: '2026-12-07',
      tagIds: [],
      ...audit,
    };

    const kariUnlinkedReview: ReviewRecord = {
      id: 'rev-kari',
      authorId: 'kari',
      subjectName: 'Panecitos',
      rating: 5,
      text: 'holy. moly.',
      date: '2026-12-07',
      tagIds: ['tag-food'],
      ...audit,
    };

    const groups = groupSideBySideReviews(
      [emiReview, kariUnlinkedReview],
      subjects,
      eventMap,
      subjectMap
    );

    expect(groups).toHaveLength(2);
    const suggestion = groups.find(group => !group.subjectId);
    expect(suggestion?.ambiguousCandidates).toEqual([panecitosTr]);
    expect(suggestion?.unlinkedReviews.map(r => r.id)).toEqual(['rev-kari']);
  });

  it('does NOT merge an unlinked review when multiple places have an item with the same name', () => {
    const subjects = [texasRoadhouse, otherBakery, panecitosTr, panecitosBakery];
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const eventMap = new Map<string, EventRecord>();

    const emiReview: ReviewRecord = {
      id: 'rev-emi',
      authorId: 'emi',
      subjectId: 'sub-panecitos-tr',
      subjectName: 'Panecitos',
      rating: 5,
      date: '2026-12-07',
      tagIds: [],
      ...audit,
    };

    const kariAmbiguousReview: ReviewRecord = {
      id: 'rev-kari',
      authorId: 'kari',
      subjectName: 'Panecitos',
      rating: 4.5,
      date: '2026-12-07',
      tagIds: [],
      ...audit,
    };

    const groups = groupSideBySideReviews(
      [emiReview, kariAmbiguousReview],
      subjects,
      eventMap,
      subjectMap
    );

    expect(groups).toHaveLength(2);
    const unlinkedGroup = groups.find((g) => !g.subjectId);
    expect(unlinkedGroup?.ambiguousCandidates).toHaveLength(2);
  });

  it('disambiguates same-name menu items via linked event placeId', () => {
    const subjects = [texasRoadhouse, otherBakery, panecitosTr, panecitosBakery];
    const eventAtBakery: EventRecord = {
      id: 'evt-bakery',
      title: 'Brunch',
      status: 'done',
      date: '2026-12-07',
      placeId: 'sub-bakery',
      tagIds: [],
      ...audit,
    };
    const eventMap = new Map([[eventAtBakery.id, eventAtBakery]]);

    const kariReviewAtBakery: ReviewRecord = {
      id: 'rev-kari',
      authorId: 'kari',
      subjectName: 'Panecitos',
      eventId: 'evt-bakery',
      rating: 4.5,
      date: '2026-12-07',
      tagIds: [],
      ...audit,
    };

    const resolved = resolveUnambiguousSubjectMatch(kariReviewAtBakery, subjects, eventMap);
    expect(resolved?.id).toBe('sub-panecitos-bakery');
    expect(findExactSubjectMatches(subjects, 'panecitos')).toHaveLength(2);
  });

  it('pairs multi-day reviews horizontally by eventId, inherits subject tags, and averages ratings', () => {
    const nyc: SubjectRecord = {
      id: 'sub-nyc',
      name: 'New York City',
      kind: 'place',
      tryStatus: 'tried',
      tagIds: ['tag-nyc'],
      ...audit,
    };
    const day1: EventRecord = {
      id: 'evt-day1',
      title: 'NYC Day 1',
      status: 'done',
      date: '2026-10-15',
      placeId: 'sub-nyc',
      tagIds: [],
      ...audit,
    };
    const day2: EventRecord = {
      id: 'evt-day2',
      title: 'NYC Day 2',
      status: 'done',
      date: '2026-10-16',
      placeId: 'sub-nyc',
      tagIds: [],
      ...audit,
    };
    const reviews: ReviewRecord[] = [
      {
        id: 'r1',
        authorId: 'kari',
        subjectId: 'sub-nyc',
        subjectName: 'New York City',
        eventId: 'evt-day1',
        rating: 5,
        date: '2026-10-15',
        tagIds: [],
        ...audit,
      },
      {
        id: 'r2',
        authorId: 'emi',
        subjectId: 'sub-nyc',
        subjectName: 'New York City',
        eventId: 'evt-day1',
        rating: 4.5,
        date: '2026-10-15',
        tagIds: [],
        ...audit,
      },
      {
        id: 'r3',
        authorId: 'kari',
        subjectId: 'sub-nyc',
        subjectName: 'New York City',
        eventId: 'evt-day2',
        rating: 4,
        date: '2026-10-16',
        tagIds: [],
        ...audit,
      },
    ];
    const subjectMap = new Map([[nyc.id, nyc]]);
    const eventMap = new Map([
      [day1.id, day1],
      [day2.id, day2],
    ]);

    const [group] = groupSideBySideReviews(reviews, [nyc], eventMap, subjectMap);
    expect(group.tagIds).toEqual(['tag-nyc']);
    expect(getMemberAverageRating(group.kariReviews)).toBe(4.5);
    expect(getMemberAverageRating(group.emiReviews)).toBe(4.5);

    const rows = pairGroupVisitRows(group, eventMap);
    expect(rows).toHaveLength(2);
    expect(rows[0].eventId).toBe('evt-day2');
    expect(rows[0].kariReviews).toHaveLength(1);
    expect(rows[0].emiReviews).toHaveLength(0);
    expect(rows[1].eventId).toBe('evt-day1');
    expect(rows[1].kariReviews).toHaveLength(1);
    expect(rows[1].emiReviews).toHaveLength(1);
  });
});
