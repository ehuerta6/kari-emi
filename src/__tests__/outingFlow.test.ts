import { describe, expect, it } from 'vitest';
import type { EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';
import {
  buildOutingReviewInputs,
  getTimelineReviewsForFilter,
  inferEventReviewContext,
  resolveOutingTitle,
} from '../utils/outingFlow';

const baseMeta = {
  tagIds: [] as string[],
  createdBy: 'kari' as const,
  updatedBy: 'kari' as const,
  createdAt: '2026-06-01T12:00:00.000Z',
  updatedAt: '2026-06-01T12:00:00.000Z',
};

describe('buildOutingReviewInputs & resolveOutingTitle', () => {
  it('builds 2 separately attributed reviews when both Kari and Emi provide input', () => {
    const inputs = buildOutingReviewInputs({
      kari: { rating: 5, text: 'Loved it' },
      emi: { rating: 4.5, text: '' },
      date: '2026-06-05',
      eventId: 'evt-1',
      subjectId: 'sub-movie-1',
      subjectName: 'Past Lives',
      tagIds: ['tag-1'],
    });
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toMatchObject({
      authorId: 'kari',
      eventId: 'evt-1',
      subjectId: 'sub-movie-1',
      subjectName: 'Past Lives',
      rating: 5,
      text: 'Loved it',
    });
    expect(inputs[1]).toMatchObject({
      authorId: 'emi',
      eventId: 'evt-1',
      subjectId: 'sub-movie-1',
      rating: 4.5,
      text: undefined,
    });
  });

  it('supports 1 review or 0 reviews cleanly', () => {
    const one = buildOutingReviewInputs({
      kari: { rating: undefined, text: '   ' },
      emi: { rating: undefined, text: 'Great ambiance' },
      date: '2026-06-05',
      eventId: 'evt-2',
      subjectName: 'Cafe Luna',
      tagIds: [],
    });
    expect(one).toHaveLength(1);
    expect(one[0].authorId).toBe('emi');
    expect(one[0].text).toBe('Great ambiance');

    const zero = buildOutingReviewInputs({
      kari: { rating: undefined, text: '' },
      emi: { rating: undefined, text: '  ' },
      date: '2026-06-05',
      eventId: 'evt-3',
      subjectName: 'Walk in the park',
      tagIds: [],
    });
    expect(zero).toHaveLength(0);
  });

  it('falls back to subjectName when explicit outing title is blank', () => {
    expect(resolveOutingTitle('  ', 'Spirited Away')).toBe('Spirited Away');
    expect(resolveOutingTitle('Friday movie night', 'Spirited Away')).toBe('Friday movie night');
  });
});

describe('inferEventReviewContext', () => {
  const movieSub: SubjectRecord = {
    ...baseMeta,
    id: 'sub-m1',
    name: 'Past Lives',
    kind: 'movie',
  };
  const placeSub: SubjectRecord = {
    ...baseMeta,
    id: 'sub-p1',
    name: 'Taco Spot',
    kind: 'place',
  };
  const subjectMap = new Map<string, SubjectRecord>([
    [movieSub.id, movieSub],
    [placeSub.id, placeSub],
  ]);

  it('infers the missing partner and movie subject when Kari already reviewed the outing', () => {
    const ev: EventRecord = {
      ...baseMeta,
      id: 'evt-movie',
      title: 'Movie night',
      status: 'done',
      date: '2026-06-05',
    };
    const reviews: ReviewRecord[] = [
      {
        ...baseMeta,
        id: 'rev-1',
        authorId: 'kari',
        eventId: ev.id,
        subjectId: 'sub-m1',
        subjectName: 'Past Lives',
        rating: 5,
        date: '2026-06-05',
      },
    ];

    const ctx = inferEventReviewContext(ev, reviews, subjectMap, 'kari');
    expect(ctx.defaultSubjectId).toBe('sub-m1');
    expect(ctx.defaultSubjectName).toBe('Past Lives');
    expect(ctx.missingAuthorId).toBe('emi');
    expect(ctx.defaultAuthorId).toBe('emi');
  });

  it('falls back to placeId and currentUserId when no reviews exist on the outing yet', () => {
    const ev: EventRecord = {
      ...baseMeta,
      id: 'evt-place',
      title: 'Dinner',
      status: 'done',
      date: '2026-06-05',
      placeId: 'sub-p1',
    };
    const ctx = inferEventReviewContext(ev, [], subjectMap, 'emi');
    expect(ctx.defaultSubjectId).toBe('sub-p1');
    expect(ctx.defaultSubjectName).toBe('Taco Spot');
    expect(ctx.missingAuthorId).toBeNull();
    expect(ctx.defaultAuthorId).toBe('emi');
  });

  it('uses the saved item on a memory with no reviews, even when it has a venue', () => {
    const event: EventRecord = {
      ...baseMeta,
      id: 'evt-first-watch',
      title: 'Friday movie night',
      status: 'done',
      placeId: placeSub.id,
      subjectId: movieSub.id,
    };
    expect(inferEventReviewContext(event, [], subjectMap, 'emi')).toMatchObject({
      defaultSubjectId: movieSub.id,
      defaultSubjectName: movieSub.name,
      defaultAuthorId: 'emi',
    });
  });

  it('keeps a free-text subject separate from its venue when adding the partner review', () => {
    const event: EventRecord = {
      ...baseMeta,
      id: 'evt-dinner',
      title: 'Friday dinner',
      placeId: placeSub.id,
      status: 'done',
    };
    const review: ReviewRecord = {
      ...baseMeta,
      id: 'rev-free-text',
      authorId: 'kari',
      eventId: event.id,
      subjectName: 'Breakfast taco',
      date: '2026-06-05',
    };
    const fromReview = inferEventReviewContext(event, [review], subjectMap, 'kari');
    expect(fromReview.defaultSubjectId).toBeUndefined();
    expect(fromReview.defaultSubjectName).toBe('Breakfast taco');
    expect(fromReview.defaultAuthorId).toBe('emi');
    const fromMemory = inferEventReviewContext(
      { ...event, subjectName: 'Breakfast taco' }, [], subjectMap, 'kari'
    );
    expect(fromMemory.defaultSubjectId).toBeUndefined();
    expect(fromMemory.defaultSubjectName).toBe('Breakfast taco');
  });
});

describe('getTimelineReviewsForFilter', () => {
  const linkedReview: ReviewRecord = {
    ...baseMeta,
    id: 'rev-linked',
    authorId: 'kari',
    eventId: 'evt-1',
    subjectId: 'sub-m1',
    subjectName: 'Past Lives',
    rating: 5,
    date: '2026-06-10',
  };
  const standaloneReview: ReviewRecord = {
    ...baseMeta,
    id: 'rev-standalone',
    authorId: 'emi',
    subjectName: 'Iced Matcha',
    rating: 4,
    date: '2026-06-02',
  };

  it('shows EVERY dated review (including linked event reviews) in date order for Timeline -> Reviews', () => {
    const result = getTimelineReviewsForFilter(
      [standaloneReview, linkedReview],
      [standaloneReview],
      'reviews'
    );
    expect(result.map((r) => r.id)).toEqual(['rev-linked', 'rev-standalone']);
  });

  it('shows only standalone reviews for Timeline -> All so linked reviews stay grouped under their outing', () => {
    const result = getTimelineReviewsForFilter(
      [standaloneReview, linkedReview],
      [standaloneReview],
      'all'
    );
    expect(result.map((r) => r.id)).toEqual(['rev-standalone']);
  });

  it('returns empty array for non-review filters', () => {
    expect(getTimelineReviewsForFilter([linkedReview], [standaloneReview], 'events')).toEqual([]);
    expect(getTimelineReviewsForFilter([linkedReview], [standaloneReview], 'movies')).toEqual([]);
  });
});
