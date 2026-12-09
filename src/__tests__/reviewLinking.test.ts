import { describe, expect, it } from 'vitest';
import type { EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';
import {
  findExactSubjectMatches,
  groupSideBySideReviews,
  normalizeSubjectMatchKey,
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

  it('aligns an unlinked review with a uniquely named menu item', () => {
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

    expect(groups).toHaveLength(1);
    expect(groups[0].subjectId).toBe('sub-panecitos-tr');
    expect(groups[0].emiReviews).toHaveLength(1);
    expect(groups[0].kariReviews).toHaveLength(1);
    expect(groups[0].unlinkedReviews.map((r) => r.id)).toEqual(['rev-kari']);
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
});
