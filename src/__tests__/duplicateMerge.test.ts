import { describe, expect, it } from 'vitest';
import type { AppDataState, EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';
import { applyLocalSubjectMerge, findDuplicateSubjectGroups } from '../utils/duplicateMerge';

function makeSubject(overrides: Partial<SubjectRecord> & { id: string; name: string; kind: string }): SubjectRecord {
  return {
    tagIds: [],
    createdBy: 'emi',
    updatedBy: 'emi',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeReview(overrides: Partial<ReviewRecord> & { id: string; subjectName: string }): ReviewRecord {
  return {
    date: '2026-12-07',
    authorId: 'emi',
    tagIds: [],
    createdBy: 'emi',
    updatedBy: 'emi',
    createdAt: '2026-12-07T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z',
    ...overrides,
  };
}

function makeEvent(overrides: Partial<EventRecord> & { id: string; title: string }): EventRecord {
  return {
    status: 'done',
    date: '2026-12-07',
    tagIds: [],
    createdBy: 'emi',
    updatedBy: 'emi',
    createdAt: '2026-12-07T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z',
    ...overrides,
  };
}

describe('duplicateMerge', () => {
  it('detects duplicate subjects by kind + normalized name and recommends the richer record', () => {
    const subjects: SubjectRecord[] = [
      makeSubject({ id: 'sub-a', name: 'Panecitos', kind: 'menu_item', parentPlaceId: 'place-1' }),
      makeSubject({ id: 'sub-b', name: '  panecitos ', kind: 'menu_item', parentPlaceId: 'place-1' }),
      makeSubject({ id: 'sub-c', name: 'Unique Spot', kind: 'place' }),
    ];
    const reviews: ReviewRecord[] = [
      makeReview({ id: 'rev-1', subjectId: 'sub-a', subjectName: 'Panecitos' }),
      makeReview({ id: 'rev-2', subjectId: 'sub-a', subjectName: 'Panecitos', authorId: 'kari' }),
    ];

    const groups = findDuplicateSubjectGroups(subjects, reviews, []);
    expect(groups).toHaveLength(1);
    expect(groups[0].recommendedKeepId).toBe('sub-a');
    expect(groups[0].subjects.map((s) => s.id)).toEqual(['sub-a', 'sub-b']);
  });

  it('does not flag menu items with the same name at two different places as duplicates', () => {
    const subjects: SubjectRecord[] = [
      makeSubject({ id: 'sub-1', name: 'Tacos', kind: 'menu_item', parentPlaceId: 'place-1' }),
      makeSubject({ id: 'sub-2', name: 'Tacos', kind: 'menu_item', parentPlaceId: 'place-2' }),
    ];

    const groups = findDuplicateSubjectGroups(subjects, [], []);
    expect(groups).toHaveLength(0);
  });

  it('keeps unlinked menu items separate from same-named items at different venues', () => {
    const subjects: SubjectRecord[] = [
      makeSubject({ id: 'a-1', name: 'Taco', kind: 'menu_item', parentPlaceId: 'place-a' }),
      makeSubject({ id: 'a-2', name: ' taco ', kind: 'menu_item', parentPlaceId: 'place-a' }),
      makeSubject({ id: 'b-1', name: 'Taco', kind: 'menu_item', parentPlaceId: 'place-b' }),
      makeSubject({ id: 'unlinked', name: 'Taco', kind: 'menu_item' }),
    ];

    const groups = findDuplicateSubjectGroups(subjects, [], []);
    expect(groups.map((group) => group.subjects.map((subject) => subject.id))).toEqual([
      ['a-1', 'a-2'],
    ]);
  });

  it('preserves photos when reassigning a subject and refuses to exceed the photo limit', () => {
    const photo = (id: string, entityId: string) => ({
      id,
      entityType: 'subject' as const,
      entityId,
      storagePath: `subject/${entityId}/${id}.jpg`,
      url: `https://example.test/${id}.jpg`,
      sortOrder: 0,
      createdBy: 'emi' as const,
      createdAt: '2026-12-01T00:00:00Z',
    });
    const keep = makeSubject({ id: 'keep', name: 'Cafe', kind: 'place', photos: [photo('one', 'keep')] });
    const drop = makeSubject({ id: 'drop', name: 'Cafe', kind: 'place', photos: [photo('two', 'drop')] });
    const state: AppDataState = {
      subjects: [keep, drop], events: [], reviews: [], preferences: [], wishlist: [], tags: [],
    };

    const merged = applyLocalSubjectMerge(state, 'keep', 'drop', 'emi', '2026-12-09T12:00:00Z');
    expect(merged.subjects).toHaveLength(1);
    expect(merged.subjects[0].photos?.map((entry) => entry.entityId)).toEqual(['keep', 'keep']);
    expect(merged.subjects[0].photos?.map((entry) => entry.storagePath)).toEqual([
      'subject/keep/one.jpg',
      'subject/drop/two.jpg',
    ]);

    const tooMany = {
      ...state,
      subjects: [
        makeSubject({ id: 'keep', name: 'Cafe', kind: 'place', photos: [
          photo('one', 'keep'), photo('two', 'keep'), photo('three', 'keep'),
        ] }),
        drop,
      ],
    };
    expect(applyLocalSubjectMerge(tooMany, 'keep', 'drop', 'emi', '2026-12-09T12:00:00Z')).toBe(tooMany);
  });

  it('merges metadata, tags, locations, and repoints reviews, preferences, events, and child items', () => {
    const state: AppDataState = {
      subjects: [
        makeSubject({
          id: 'keep-place',
          name: 'Dutch Bros',
          kind: 'place',
          tagIds: ['t1'],
          locations: [{ id: 'l1', label: 'West', address: '100 Main St', sortOrder: 0 }],
        }),
        makeSubject({
          id: 'drop-place',
          name: 'dutch bros',
          kind: 'place',
          tagIds: ['t1', 't2'],
          notes: 'Great drive-thru coffee',
          locations: [
            { id: 'l2', label: 'West dup', address: '100 Main St', sortOrder: 0 },
            { id: 'l3', label: 'East', address: '200 Oak Ave', sortOrder: 1 },
          ],
        }),
        makeSubject({
          id: 'child-drink',
          name: 'Mango Smoothie',
          kind: 'menu_item',
          parentPlaceId: 'drop-place',
        }),
      ],
      reviews: [
        makeReview({ id: 'rev-1', subjectId: 'drop-place', subjectName: 'dutch bros' }),
      ],
      preferences: [
        {
          id: 'pref-1',
          personId: 'kari',
          title: 'Iced drink',
          subjectId: 'drop-place',
          subjectName: 'dutch bros',
          note: 'No sugar',
          tagIds: [],
          createdBy: 'kari',
          updatedBy: 'kari',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      events: [
        makeEvent({ id: 'ev-1', title: 'Coffee run', placeId: 'drop-place', subjectId: 'drop-place', subjectName: 'dutch bros' }),
      ],
      wishlist: [],
      tags: [],
    };

    const merged = applyLocalSubjectMerge(state, 'keep-place', 'drop-place', 'emi', '2026-12-09T12:00:00Z');
    expect(merged.subjects.map((s) => s.id)).toEqual(['keep-place', 'child-drink']);

    const kept = merged.subjects.find((s) => s.id === 'keep-place')!;
    expect(kept.tagIds).toEqual(['t1', 't2']);
    expect(kept.notes).toBe('Great drive-thru coffee');
    expect(kept.locations?.map((l) => l.address)).toEqual(['100 Main St', '200 Oak Ave']);

    const child = merged.subjects.find((s) => s.id === 'child-drink')!;
    expect(child.parentPlaceId).toBe('keep-place');

    expect(merged.reviews[0].subjectId).toBe('keep-place');
    expect(merged.reviews[0].subjectName).toBe('Dutch Bros');
    expect(merged.preferences[0].subjectId).toBe('keep-place');
    expect(merged.events[0].placeId).toBe('keep-place');
    expect(merged.events[0].subjectId).toBe('keep-place');
  });
});
