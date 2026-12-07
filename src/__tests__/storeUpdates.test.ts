import { describe, expect, it } from 'vitest';
import { INITIAL_MOCK_DATA } from '../data/mockData';
import { createSessionLoadScope } from '../data/sessionLoadScope';
import { applyTagChange } from '../data/tagChanges';

describe('session loads', () => {
  it('rejects an in flight refresh after the session ends or changes', () => {
    const scope = createSessionLoadScope();
    const initialLoadIsCurrent = scope.capture();
    const refreshIsCurrent = scope.capture();

    expect(refreshIsCurrent()).toBe(true);
    scope.invalidate();

    expect(initialLoadIsCurrent()).toBe(false);
    expect(refreshIsCurrent()).toBe(false);
    expect(scope.capture()()).toBe(true);
  });
});

describe('tag changes', () => {
  const source = INITIAL_MOCK_DATA.tags[0];

  it('uses the tag ID returned by the server even if the target is absent locally', () => {
    const target = { id: 'tag-created-on-another-device', name: 'combined' };
    const result = applyTagChange(INITIAL_MOCK_DATA, source.id, target);

    expect(result.tags).toContainEqual(target);
    expect(result.tags.some((tag) => tag.id === source.id)).toBe(false);
    for (const collection of ['events', 'subjects', 'reviews', 'preferences', 'wishlist'] as const) {
      const tagged = INITIAL_MOCK_DATA[collection].filter((card) => card.tagIds.includes(source.id));
      const updated = result[collection].filter((card) => card.tagIds.includes(target.id));
      expect(updated.map((card) => card.id)).toEqual(tagged.map((card) => card.id));
      expect(result[collection].some((card) => card.tagIds.includes(source.id))).toBe(false);
    }
  });

  it('keeps card associations when the server renames the existing ID', () => {
    const result = applyTagChange(INITIAL_MOCK_DATA, source.id, { ...source, name: 'renamed' });

    expect(result.tags).toContainEqual({ ...source, name: 'renamed' });
    expect(result.events).toBe(INITIAL_MOCK_DATA.events);
  });
});
