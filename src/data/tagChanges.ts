import type { AppDataState, TagRecord } from '../types/domain';

export function applyTagChange(
  data: AppDataState,
  sourceId: string,
  saved: TagRecord
): AppDataState {
  const tags = data.tags
    .filter((tag) => tag.id !== sourceId || tag.id === saved.id)
    .map((tag) => (tag.id === saved.id ? saved : tag));

  if (!tags.some((tag) => tag.id === saved.id)) tags.push(saved);
  if (sourceId === saved.id) return { ...data, tags };

  const remap = <T extends { tagIds: string[] }>(card: T): T => {
    if (!card.tagIds.includes(sourceId)) return card;
    const tagIds = card.tagIds.map((id) => (id === sourceId ? saved.id : id));
    return { ...card, tagIds: [...new Set(tagIds)] };
  };

  return {
    ...data,
    tags,
    events: data.events.map(remap),
    subjects: data.subjects.map(remap),
    reviews: data.reviews.map(remap),
    preferences: data.preferences.map(remap),
    wishlist: data.wishlist.map(remap),
  };
}
