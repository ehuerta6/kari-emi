import { describe, expect, it } from 'vitest';
import {
  computeCoupleRecap,
  findDuplicateAuthorReview,
  getDateIdeaCandidates,
  getLatestReviewByAuthor,
  getPlaceLocations,
  getVisibleWishlistStatus,
  isMovieSubject,
  matchesLocalYear,
  matchesSubjectQuery,
  pickRandomDateIdea,
  resolveAutoReviewDate,
  sortEventsNewestFirst,
  sortSubjectsNewestFirst,
  splitPendingEvents,
} from '../utils/subjects';
import { MAX_PHOTO_BYTES, validatePhotoFile } from '../lib/storage';
import type { AppDataState, EventRecord, ReviewBucket, ReviewRecord, SubjectRecord } from '../types/domain';

const bucketOf = (slug?: string): ReviewBucket => {
  if (slug === 'movie') return 'movies';
  if (slug === 'place') return 'places';
  if (slug === 'menu_item') return 'food';
  return 'other';
};

const baseMeta = {
  tagIds: [] as string[],
  createdBy: 'kari' as const,
  updatedBy: 'kari' as const,
  createdAt: '2026-03-10T12:00:00.000Z',
  updatedAt: '2026-03-10T12:00:00.000Z',
};

describe('getPlaceLocations', () => {
  it('returns relational locations when present', () => {
    const locs = getPlaceLocations({
      location: 'Old address',
      locations: [
        { id: 'l1', label: 'Downtown', address: '123 Main St', sortOrder: 0 },
        { id: 'l2', label: 'Westside', address: '456 Mesa St', sortOrder: 1 },
      ],
    });
    expect(locs).toHaveLength(2);
    expect(locs[0].label).toBe('Downtown');
    expect(locs[1].address).toBe('456 Mesa St');
  });

  it('falls back to legacy location string when locations array is empty', () => {
    const locs = getPlaceLocations({ location: '789 Coffee Ave', locations: [] });
    expect(locs).toHaveLength(1);
    expect(locs[0].address).toBe('789 Coffee Ave');
  });

  it('returns empty array when no location exists', () => {
    expect(getPlaceLocations({ location: '   ' })).toEqual([]);
  });
});

describe('isMovieSubject', () => {
  it('detects movies by kind bucket, tmdbId, or posterPath', () => {
    expect(isMovieSubject({ kind: 'movie' }, bucketOf)).toBe(true);
    expect(isMovieSubject({ kind: 'other', tmdbId: 129 }, bucketOf)).toBe(true);
    expect(isMovieSubject({ kind: 'other', posterPath: '/abc.jpg' }, bucketOf)).toBe(true);
    expect(isMovieSubject({ kind: 'place' }, bucketOf)).toBe(false);
  });
});

describe('matchesSubjectQuery', () => {
  const samplePlace: SubjectRecord = {
    ...baseMeta,
    id: 'p1',
    name: 'Cafe Luna',
    kind: 'place',
    notes: 'Great oat matcha',
    locations: [
      { id: 'l1', label: 'Downtown', address: '100 Main St', sortOrder: 0 },
      { id: 'l2', label: 'Kern Place', address: '200 Cincinnati Ave', sortOrder: 1 },
    ],
    tagIds: ['t-cozy'],
  };

  const sampleMovie: SubjectRecord = {
    ...baseMeta,
    id: 'm1',
    name: 'Spirited Away',
    kind: 'movie',
    releaseYear: 2001,
    tagIds: ['t-ghibli'],
  };

  const tagMap = new Map([
    ['t-cozy', 'cozy'],
    ['t-ghibli', 'ghibli'],
  ]);

  it('matches across multi-location labels, addresses, notes, releaseYear, and tags', () => {
    expect(matchesSubjectQuery(samplePlace, 'kern', tagMap)).toBe(true);
    expect(matchesSubjectQuery(samplePlace, 'cincinnati', tagMap)).toBe(true);
    expect(matchesSubjectQuery(samplePlace, 'matcha', tagMap)).toBe(true);
    expect(matchesSubjectQuery(samplePlace, 'cozy', tagMap)).toBe(true);
    expect(matchesSubjectQuery(samplePlace, 'sushi', tagMap)).toBe(false);

    expect(matchesSubjectQuery(sampleMovie, '2001', tagMap)).toBe(true);
    expect(matchesSubjectQuery(sampleMovie, 'ghibli', tagMap)).toBe(true);
    expect(matchesSubjectQuery(sampleMovie, '1999', tagMap)).toBe(false);
  });
});

describe('getVisibleWishlistStatus (surprise reservation privacy)', () => {
  it('hides reserved status from the recipient while showing it to the partner', () => {
    const reservedForKari = { status: 'reserved' as const, recipientId: 'kari' as const };
    expect(getVisibleWishlistStatus(reservedForKari, 'kari')).toBe('pending');
    expect(getVisibleWishlistStatus(reservedForKari, 'emi')).toBe('reserved');
  });

  it('preserves pending and acquired for everyone', () => {
    expect(getVisibleWishlistStatus({ status: 'acquired', recipientId: 'kari' }, 'kari')).toBe(
      'acquired'
    );
    expect(getVisibleWishlistStatus({ status: 'pending', recipientId: 'emi' }, 'kari')).toBe(
      'pending'
    );
  });
});

describe('matchesLocalYear & computeCoupleRecap', () => {
  it('matches calendar YYYY-MM-DD and ISO timestamps accurately', () => {
    expect(matchesLocalYear('2026-01-01', 2026)).toBe(true);
    expect(matchesLocalYear('2025-12-31', 2026)).toBe(false);
    expect(matchesLocalYear('2026-06-15T12:00:00.000Z', 2026)).toBe(true);
    expect(matchesLocalYear(undefined, 2026)).toBe(false);
  });

  const state: AppDataState = {
    tags: [],
    preferences: [],
    wishlist: [],
    events: [
      { ...baseMeta, id: 'e1', title: 'Dinner', status: 'done', date: '2026-04-02' },
      { ...baseMeta, id: 'e2', title: 'Old trip', status: 'done', date: '2025-11-10' },
      { ...baseMeta, id: 'e3', title: 'Future', status: 'pending', date: '2026-06-01' },
      { ...baseMeta, id: 'e4', title: 'Empty date done', status: 'done', date: '', startsAt: '2026-07-04T19:00:00.000Z' },
    ],
    subjects: [
      { ...baseMeta, id: 'p1', name: 'Taco Spot', kind: 'place', tryStatus: 'tried', date: '2026-02-14' },
      { ...baseMeta, id: 'p2', name: 'Ramen Wishlist', kind: 'place', tryStatus: 'want_to_try', date: '2026-03-01' },
      { ...baseMeta, id: 'p3', name: 'Empty date cafe', kind: 'place', tryStatus: 'tried', date: '' },
      { ...baseMeta, id: 'm1', name: 'Past Lives', kind: 'movie', tryStatus: 'tried', date: '2026-05-01' },
      { ...baseMeta, id: 'm2', name: 'Dune', kind: 'movie', tryStatus: 'want_to_try', date: '2026-05-02' },
    ],
    reviews: [
      { ...baseMeta, id: 'r1', date: '2026-02-14', authorId: 'kari', subjectId: 'p1', subjectName: 'Taco Spot', rating: 5 },
      { ...baseMeta, id: 'r2', date: '2026-02-14', authorId: 'emi', subjectId: 'p1', subjectName: 'Taco Spot', rating: 4.5 },
      { ...baseMeta, id: 'r3', date: '2026-05-01', authorId: 'kari', subjectId: 'm1', subjectName: 'Past Lives', rating: 5 },
      { ...baseMeta, id: 'r4', date: '2026-05-01', authorId: 'emi', subjectId: 'm1', subjectName: 'Past Lives', rating: 2.5 },
      // 2025 reviews should NOT affect 2026 recap highlights
      { ...baseMeta, id: 'r5', date: '2025-08-01', authorId: 'kari', subjectId: 'old', subjectName: 'Old Five Star', rating: 5 },
      { ...baseMeta, id: 'r6', date: '2025-08-01', authorId: 'emi', subjectId: 'old', subjectName: 'Old Five Star', rating: 5 },
    ],
  };

  it('computes yearly counts, empty-string date fallback, top rated together, and biggest disagreement', () => {
    const recap = computeCoupleRecap(state, bucketOf, 2026);
    expect(recap.completedEventsCount).toBe(2);
    expect(recap.newPlacesCount).toBe(2);
    expect(recap.moviesWatchedCount).toBe(1);
    expect(recap.wantToTryCount).toBe(2);
    expect(recap.topRatedTogether?.subjectName).toBe('Taco Spot');
    expect(recap.topRatedTogether?.avgRating).toBe(4.75);
    expect(recap.biggestDisagreement?.subjectName).toBe('Past Lives');
    expect(recap.biggestDisagreement?.diff).toBe(2.5);
  });
});

describe('splitPendingEvents (Scheduled plans vs Ideas)', () => {
  it('sorts plans on the same day by start time', () => {
    const early: EventRecord = {
      ...baseMeta, id: 'early', title: 'Brunch', status: 'pending', date: '2026-07-05',
      startsAt: new Date(2026, 6, 5, 10).toISOString(), createdAt: '2026-01-01T00:00:00Z',
    };
    const late: EventRecord = {
      ...early, id: 'late', title: 'Dinner',
      startsAt: new Date(2026, 6, 5, 20).toISOString(), createdAt: '2026-01-02T00:00:00Z',
    };
    expect(splitPendingEvents([late, early]).scheduled.map((event) => event.id)).toEqual(['early', 'late']);
  });

  it('separates dated scheduled plans (ascending) from undated ideas (newest first)', () => {
    const events: EventRecord[] = [
      { ...baseMeta, id: 'idea-old', title: 'Pottery class', status: 'pending', createdAt: '2026-01-01T00:00:00.000Z' },
      { ...baseMeta, id: 'plan-late', title: 'Concert', status: 'pending', date: '2026-08-20' },
      { ...baseMeta, id: 'idea-new', title: 'Picnic', status: 'pending', createdAt: '2026-06-01T00:00:00.000Z' },
      { ...baseMeta, id: 'plan-early', title: 'Brunch', status: 'pending', date: '2026-07-05' },
    ];
    const { scheduled, ideas } = splitPendingEvents(events);
    expect(scheduled.map((e) => e.id)).toEqual(['plan-early', 'plan-late']);
    expect(ideas.map((e) => e.id)).toEqual(['idea-new', 'idea-old']);
  });

  it('handles empty arrays, whitespace/malformed dates, and Idea <-> Plan transitions', () => {
    expect(splitPendingEvents([])).toEqual({ scheduled: [], ideas: [] });

    const messy: EventRecord[] = [
      { ...baseMeta, id: 'blank', title: 'Blank date', status: 'pending', date: '   ' },
      { ...baseMeta, id: 'malformed', title: 'Bad date', status: 'pending', date: 'next friday' },
      { ...baseMeta, id: 'valid', title: 'Valid plan', status: 'pending', date: '2026-09-10' },
    ];
    const res = splitPendingEvents(messy);
    expect(res.scheduled.map((e) => e.id)).toEqual(['valid']);
    expect(res.ideas.map((e) => e.id)).toContain('blank');
    expect(res.ideas.map((e) => e.id)).toContain('malformed');

    // Idea -> Plan transition by setting date
    const promoted = splitPendingEvents([{ ...messy[0], date: '2026-10-01' }]);
    expect(promoted.scheduled).toHaveLength(1);
    expect(promoted.ideas).toHaveLength(0);

    // Plan -> Idea transition by clearing date
    const demoted = splitPendingEvents([{ ...messy[2], date: undefined }]);
    expect(demoted.scheduled).toHaveLength(0);
    expect(demoted.ideas).toHaveLength(1);
  });
});

describe('findDuplicateAuthorReview', () => {
  const reviews: ReviewRecord[] = [
    { ...baseMeta, id: 'r1', authorId: 'kari', subjectId: 'sub-1', subjectName: 'Past Lives', date: '2026-03-01', rating: 5 },
    { ...baseMeta, id: 'r1-rewatch', authorId: 'kari', subjectId: 'sub-1', subjectName: 'Past Lives', date: '2026-05-15', rating: 4.5 },
    { ...baseMeta, id: 'r2', authorId: 'emi', subjectId: 'sub-2', subjectName: 'Cafe Luna', date: '2026-04-01', rating: 4.5 },
    { ...baseMeta, id: 'r3-free', authorId: 'kari', subjectName: 'Corner Bakery', date: '2026-02-01', rating: 4 },
  ];

  it('warns when the same author already reviewed the subject and returns the newest deterministically', () => {
    expect(findDuplicateAuthorReview(reviews, 'kari', 'sub-1', 'Past Lives')?.id).toBe('r1-rewatch');
    expect(findDuplicateAuthorReview(reviews, 'kari', '', '  past   lives ')?.id).toBe('r1-rewatch');
  });

  it('matches when only one side has subjectId (linked vs free-text)', () => {
    expect(findDuplicateAuthorReview(reviews, 'kari', 'sub-corner', 'Corner Bakery')?.id).toBe('r3-free');
  });

  it('does NOT falsely match two distinct saved subjects with the same name', () => {
    expect(findDuplicateAuthorReview(reviews, 'kari', 'sub-different', 'Past Lives')).toBeUndefined();
  });

  it('does NOT warn when only the partner has reviewed the subject', () => {
    expect(findDuplicateAuthorReview(reviews, 'emi', 'sub-1', 'Past Lives')).toBeUndefined();
    expect(findDuplicateAuthorReview(reviews, 'kari', 'sub-2', 'Cafe Luna')).toBeUndefined();
  });

  it('respects excludeReviewId when editing', () => {
    expect(findDuplicateAuthorReview(reviews, 'kari', 'sub-1', 'Past Lives', 'r1-rewatch')?.id).toBe('r1');
    expect(findDuplicateAuthorReview(reviews, 'emi', 'sub-2', 'Cafe Luna', 'r2')).toBeUndefined();
  });
});

describe('getLatestReviewByAuthor', () => {
  it('returns the newest review for an author across rewatches regardless of input order', () => {
    const reviews: ReviewRecord[] = [
      { ...baseMeta, id: 'old', authorId: 'kari', subjectId: 'm1', subjectName: 'Past Lives', date: '2025-02-01', rating: 4 },
      { ...baseMeta, id: 'newest', authorId: 'kari', subjectId: 'm1', subjectName: 'Past Lives', date: '2026-06-10', rating: 5 },
      { ...baseMeta, id: 'mid', authorId: 'kari', subjectId: 'm1', subjectName: 'Past Lives', date: '2026-01-15', rating: 4.5 },
      { ...baseMeta, id: 'emi-only', authorId: 'emi', subjectId: 'm1', subjectName: 'Past Lives', date: '2026-05-01', rating: 3.5 },
    ];
    expect(getLatestReviewByAuthor(reviews, 'kari')?.id).toBe('newest');
    expect(getLatestReviewByAuthor(reviews, 'emi')?.id).toBe('emi-only');
    expect(getLatestReviewByAuthor([], 'kari')).toBeUndefined();
  });
});

describe('resolveAutoReviewDate', () => {
  it('prefers eventDate, then subjectDate, then fallbackDate', () => {
    expect(
      resolveAutoReviewDate({
        eventDate: '2026-05-10',
        subjectDate: '2026-04-01',
        fallbackDate: '2026-06-01',
      })
    ).toBe('2026-05-10');

    expect(
      resolveAutoReviewDate({
        eventDate: '',
        subjectDate: '2026-04-01',
        fallbackDate: '2026-06-01',
      })
    ).toBe('2026-04-01');

    expect(
      resolveAutoReviewDate({
        eventDate: undefined,
        subjectDate: '   ',
        fallbackDate: '2026-06-01',
      })
    ).toBe('2026-06-01');
  });
});

describe('sortSubjectsNewestFirst & sortEventsNewestFirst', () => {
  it('orders subjects newest first by date or createdAt without mutating input', () => {
    const subjects: SubjectRecord[] = [
      { ...baseMeta, id: 's1', name: 'Old', kind: 'place', date: '2025-01-10', createdAt: '2025-01-10T00:00:00.000Z' },
      { ...baseMeta, id: 's2', name: 'Newest', kind: 'movie', date: '2026-06-05', createdAt: '2026-06-05T00:00:00.000Z' },
      { ...baseMeta, id: 's3', name: 'Middle undated', kind: 'place', createdAt: '2026-03-01T00:00:00.000Z' },
    ];
    const snapshot = subjects.map((s) => s.id);
    expect(sortSubjectsNewestFirst(subjects).map((s) => s.id)).toEqual(['s2', 's3', 's1']);
    expect(subjects.map((s) => s.id)).toEqual(snapshot);
  });

  it('ranks a dated item on the same day ahead of earlier timestamps and breaks ties by createdAt/name', () => {
    const subjects: SubjectRecord[] = [
      { ...baseMeta, id: 's-tie-b', name: 'Bravo', kind: 'place', date: '2026-06-05', createdAt: '2026-06-05T10:00:00.000Z' },
      { ...baseMeta, id: 's-tie-a', name: 'Alpha', kind: 'place', date: '2026-06-05', createdAt: '2026-06-05T12:00:00.000Z' },
      { ...baseMeta, id: 's-evening', name: 'Evening Undated', kind: 'place', createdAt: '2026-06-05T23:00:00.000Z' },
    ];
    const sorted = sortSubjectsNewestFirst(subjects);
    expect(sorted[0].id).toBe('s-tie-a');
    expect(sorted[1].id).toBe('s-tie-b');
  });

  it('orders events newest first by date or createdAt without mutating input', () => {
    const events: EventRecord[] = [
      { ...baseMeta, id: 'e1', title: 'Old', status: 'done', date: '2025-05-01', createdAt: '2025-05-01T00:00:00.000Z' },
      { ...baseMeta, id: 'e2', title: 'Latest', status: 'done', date: '2026-09-01', createdAt: '2026-09-01T00:00:00.000Z' },
      { ...baseMeta, id: 'e3', title: 'Mid idea', status: 'pending', createdAt: '2026-04-01T00:00:00.000Z' },
    ];
    const snapshot = events.map((e) => e.id);
    expect(sortEventsNewestFirst(events).map((e) => e.id)).toEqual(['e2', 'e3', 'e1']);
    expect(events.map((e) => e.id)).toEqual(snapshot);
  });
});

describe('Date-Night Picker helpers', () => {
  const state: AppDataState = {
    tags: [{ id: 't1', name: 'cozy' }],
    reviews: [],
    preferences: [],
    wishlist: [],
    events: [
      { ...baseMeta, id: 'e1', title: 'Picnic', status: 'pending', tagIds: ['t1'] },
      { ...baseMeta, id: 'e2', title: 'Done event', status: 'done', date: '2026-01-01', tagIds: ['t1'] },
    ],
    subjects: [
      { ...baseMeta, id: 'p1', name: 'Coffee Bar', kind: 'place', tryStatus: 'want_to_try', tagIds: ['t1'] },
      { ...baseMeta, id: 'm1', name: 'Inception', kind: 'movie', releaseYear: 2010, tryStatus: 'tried', tagIds: [] },
    ],
  };

  it('filters candidates by mode and optional tagId', () => {
    expect(getDateIdeaCandidates(state, { mode: 'plans', getReviewBucket: bucketOf })).toHaveLength(1);
    expect(getDateIdeaCandidates(state, { mode: 'want_to_try', getReviewBucket: bucketOf })).toHaveLength(1);
    expect(getDateIdeaCandidates(state, { mode: 'movies', getReviewBucket: bucketOf })).toHaveLength(1);
    expect(getDateIdeaCandidates(state, { mode: 'movies', tagId: 't1', getReviewBucket: bucketOf })).toHaveLength(0);
    expect(getDateIdeaCandidates(state, { mode: 'all', tagId: 't1', getReviewBucket: bucketOf })).toHaveLength(2);
  });

  it('respects excludeId when multiple candidates exist', () => {
    const picked = pickRandomDateIdea(state, {
      mode: 'all',
      tagId: 't1',
      excludeId: 'subject:p1',
      getReviewBucket: bucketOf,
      random: () => 0,
    });
    expect(picked?.id).toBe('event:e1');
  });
});

describe('validatePhotoFile', () => {
  it('accepts valid images and rejects unsupported types, empty files, or oversized files', () => {
    const valid = new File(['abc'], 'photo.jpg', { type: 'image/jpeg' });
    expect(validatePhotoFile(valid)).toBeNull();

    const empty = new File([], 'empty.jpg', { type: 'image/jpeg' });
    expect(validatePhotoFile(empty)).toMatch(/empty/i);

    const wrongType = new File(['abc'], 'doc.pdf', { type: 'application/pdf' });
    expect(validatePhotoFile(wrongType)).toMatch(/JPG, PNG, WebP, or GIF/i);

    const tooBig = {
      name: 'huge.png',
      type: 'image/png',
      size: MAX_PHOTO_BYTES + 1,
    } as File;
    expect(validatePhotoFile(tooBig)).toMatch(/5 MB/i);
  });
});
