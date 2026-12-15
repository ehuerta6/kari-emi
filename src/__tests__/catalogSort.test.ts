import { describe, expect, it } from 'vitest';
import type { EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';
import {
  getCompletedVisitCounts,
  computeReviewCompareCounts,
  computeSubjectRatingSummary,
  sortMovies,
  sortPlaces,
} from '../utils/catalogSort';

const now = '2026-12-07T00:00:00Z';

function makeSubject(overrides: Partial<SubjectRecord> & { id: string; name: string }): SubjectRecord {
  return {
    kind: 'movie',
    tryStatus: 'tried',
    tagIds: [],
    createdAt: now,
    updatedAt: now,
    createdBy: 'kari',
    updatedBy: 'kari',
    ...overrides,
  };
}

function makeReview(overrides: Partial<ReviewRecord> & { id: string; authorId: 'kari' | 'emi' }): ReviewRecord {
  return {
    subjectName: 'Test',
    date: '2026-12-07',
    tagIds: [],
    createdAt: now,
    updatedAt: now,
    createdBy: overrides.authorId,
    updatedBy: overrides.authorId,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<EventRecord> & { id: string; title: string }): EventRecord {
  return {
    status: 'done',
    date: '2026-12-07',
    tagIds: [],
    createdAt: now,
    updatedAt: now,
    createdBy: 'kari',
    updatedBy: 'kari',
    ...overrides,
  };
}

describe('catalogSort & rating summaries', () => {
  it('keeps individual ratings and computes Both loved it / Split take consensus', () => {
    const reviews: ReviewRecord[] = [
      makeReview({ id: 'r1', authorId: 'kari', subjectId: 'm1', rating: 5 }),
      makeReview({ id: 'r2', authorId: 'emi', subjectId: 'm1', rating: 4.5 }),
      makeReview({ id: 'r3', authorId: 'kari', subjectId: 'm2', rating: 5 }),
      makeReview({ id: 'r4', authorId: 'emi', subjectId: 'm2', rating: 2.5 }),
    ];

    const loved = computeSubjectRatingSummary('m1', reviews);
    expect(loved.kariRating).toBe(5);
    expect(loved.emiRating).toBe(4.5);
    expect(loved.consensus?.label).toBe('Both loved it');

    const split = computeSubjectRatingSummary('m2', reviews);
    expect(split.kariRating).toBe(5);
    expect(split.emiRating).toBe(2.5);
    expect(split.consensus?.label).toBe('Split take');
  });

  it('sorts movies by highest_rated, release_year, and az', () => {
    const movies = [
      makeSubject({ id: 'm1', name: 'Zootopia', releaseYear: 2016 }),
      makeSubject({ id: 'm2', name: 'Arrival', releaseYear: 2024 }),
      makeSubject({ id: 'm3', name: 'Past Lives', releaseYear: 2023 }),
    ];
    const reviews = [
      makeReview({ id: 'r1', authorId: 'kari', subjectId: 'm1', rating: 5 }),
      makeReview({ id: 'r2', authorId: 'kari', subjectId: 'm3', rating: 4 }),
      makeReview({ id: 'r3', authorId: 'emi', subjectId: 'm1', rating: 1 }),
    ];

    expect(sortMovies(movies, 'highest_rated', reviews).map((m) => m.id)).toEqual(['m1', 'm3', 'm2']);
    expect(sortMovies(movies, 'release_year', reviews).map((m) => m.id)).toEqual(['m2', 'm3', 'm1']);
    expect(sortMovies(movies, 'az', reviews).map((m) => m.id)).toEqual(['m2', 'm3', 'm1']);
  });

  it('sorts places by most_visited and highest_rated', () => {
    const places = [
      makeSubject({ id: 'p1', kind: 'place', name: 'Cafe A' }),
      makeSubject({ id: 'p2', kind: 'place', name: 'Cafe B' }),
    ];
    const events = [
      makeEvent({ id: 'e1', title: 'Visit 1', placeId: 'p2' }),
      makeEvent({ id: 'e2', title: 'Visit 2', placeId: 'p2' }),
      makeEvent({ id: 'e3', title: 'Visit 3', placeId: 'p1' }),
      makeEvent({ id: 'e4', title: 'Upcoming visit', placeId: 'p1', status: 'pending' }),
    ];
    const reviews = [
      makeReview({ id: 'r1', authorId: 'kari', subjectId: 'p1', rating: 5 }),
      makeReview({ id: 'r2', authorId: 'emi', subjectId: 'p2', rating: 3.5 }),
    ];

    expect(sortPlaces(places, 'most_visited', reviews, events).map((p) => p.id)).toEqual(['p2', 'p1']);
    expect(sortPlaces(places, 'highest_rated', reviews, events).map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('computes review compare counts including missing_mine for active user', () => {
    const reviews = [
      makeReview({ id: 'r1', authorId: 'kari', subjectId: 's1', subjectName: 'S1' }),
      makeReview({ id: 'r2', authorId: 'emi', subjectId: 's1', subjectName: 'S1' }),
      makeReview({ id: 'r3', authorId: 'emi', subjectId: 's2', subjectName: 'S2' }),
      makeReview({ id: 'r4', authorId: 'kari', subjectId: 's3', subjectName: 'S3' }),
    ];

    const forKari = computeReviewCompareCounts(reviews, 'kari');
    expect(forKari).toEqual({ all: 3, both: 1, missing_mine: 1, waiting: 2 });

    const forEmi = computeReviewCompareCounts(reviews, 'emi');
    expect(forEmi).toEqual({ all: 3, both: 1, missing_mine: 1, waiting: 2 });
  });
});

it('counts additional stops once per completed memory', () => {
  const counts = getCompletedVisitCounts([
    makeEvent({ id: 'a', title: 'Day out', placeId: 'cafe', subjectId: 'cafe', itemIds: ['park'] }),
    makeEvent({ id: 'b', title: 'Next time', itemIds: ['park'], status: 'pending' }),
  ]);
  expect([...counts]).toEqual([['cafe', 1], ['park', 1]]);
});

it('does not pair unlinked reviews across memories', () => {
  const reviews = [
    makeReview({ id: 'r1', subjectName: 'Tea', authorId: 'kari', eventId: 'day1' }),
    makeReview({ id: 'r2', subjectName: 'Tea', authorId: 'emi', eventId: 'day2' }),
  ];
  expect(computeReviewCompareCounts(reviews, 'kari').both).toBe(0);
  reviews[1].eventId = 'day1';
  expect(computeReviewCompareCounts(reviews, 'kari').both).toBe(1);
});
