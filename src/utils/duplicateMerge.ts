import type {
  AppDataState,
  EventRecord,
  MemberId,
  PlaceLocation,
  ReviewRecord,
  SubjectRecord,
} from '../types/domain';
import { normalizeSubjectMatchKey } from './reviewLinking';

export interface DuplicateSubjectGroup {
  key: string;
  kind: string;
  normalizedName: string;
  subjects: SubjectRecord[];
  recommendedKeepId: string;
}

function scoreSubjectForKeep(
  subject: SubjectRecord,
  reviewCount: number,
  eventCount: number
): number {
  let score = reviewCount * 10 + eventCount * 6;
  if (subject.notes?.trim()) score += 3;
  if (subject.posterPath || subject.tmdbId) score += 3;
  if (subject.locations && subject.locations.length > 0) score += 2;
  if (subject.parentPlaceId) score += 2;
  if (subject.photos && subject.photos.length > 0) score += 2;
  return score;
}

export function findDuplicateSubjectGroups(
  subjects: SubjectRecord[],
  reviews: ReviewRecord[],
  events: EventRecord[]
): DuplicateSubjectGroup[] {
  const reviewCountBySubject = new Map<string, number>();
  for (const rev of reviews) {
    if (rev.subjectId) {
      reviewCountBySubject.set(rev.subjectId, (reviewCountBySubject.get(rev.subjectId) ?? 0) + 1);
    }
  }

  const eventCountBySubject = new Map<string, number>();
  for (const ev of events) {
    if (ev.subjectId) {
      eventCountBySubject.set(ev.subjectId, (eventCountBySubject.get(ev.subjectId) ?? 0) + 1);
    }
    if (ev.placeId && ev.placeId !== ev.subjectId) {
      eventCountBySubject.set(ev.placeId, (eventCountBySubject.get(ev.placeId) ?? 0) + 1);
    }
  }

  // Group by (kind, normalizedName). For menu_item, keep items from different parent places
  // separate unless one of them is unlinked (no parentPlaceId).
  const byKindAndName = new Map<string, SubjectRecord[]>();
  for (const sub of subjects) {
    const normalizedName = normalizeSubjectMatchKey(sub.name);
    if (!normalizedName) continue;
    const baseKey = `${sub.kind}::${normalizedName}`;
    const list = byKindAndName.get(baseKey);
    if (list) list.push(sub);
    else byKindAndName.set(baseKey, [sub]);
  }

  const groups: DuplicateSubjectGroup[] = [];

  for (const [baseKey, list] of byKindAndName.entries()) {
    if (list.length < 2) continue;
    const kind = list[0].kind;
    const normalizedName = normalizeSubjectMatchKey(list[0].name);

    if (kind === 'menu_item') {
      const parentIds = new Set(list.map((s) => s.parentPlaceId).filter(Boolean));
      const hasUnlinked = list.some((s) => !s.parentPlaceId);
      if (parentIds.size > 1 && !hasUnlinked) {
        // Group strictly by parentPlaceId so items at different restaurants don't collide.
        const byParent = new Map<string, SubjectRecord[]>();
        for (const sub of list) {
          const pk = sub.parentPlaceId ?? '';
          const bucket = byParent.get(pk);
          if (bucket) bucket.push(sub);
          else byParent.set(pk, [sub]);
        }
        for (const [parentId, bucket] of byParent.entries()) {
          if (bucket.length < 2) continue;
          groups.push(
            buildDuplicateGroup(
              `${baseKey}::${parentId}`,
              kind,
              normalizedName,
              bucket,
              reviewCountBySubject,
              eventCountBySubject
            )
          );
        }
        continue;
      }
    }

    groups.push(
      buildDuplicateGroup(
        baseKey,
        kind,
        normalizedName,
        list,
        reviewCountBySubject,
        eventCountBySubject
      )
    );
  }

  return groups.sort((a, b) => a.normalizedName.localeCompare(b.normalizedName));
}

function buildDuplicateGroup(
  key: string,
  kind: string,
  normalizedName: string,
  subjects: SubjectRecord[],
  reviewCountBySubject: Map<string, number>,
  eventCountBySubject: Map<string, number>
): DuplicateSubjectGroup {
  const sorted = [...subjects].sort((a, b) => {
    const scoreDiff =
      scoreSubjectForKeep(
        b,
        reviewCountBySubject.get(b.id) ?? 0,
        eventCountBySubject.get(b.id) ?? 0
      ) -
      scoreSubjectForKeep(
        a,
        reviewCountBySubject.get(a.id) ?? 0,
        eventCountBySubject.get(a.id) ?? 0
      );
    if (scoreDiff !== 0) return scoreDiff;
    return a.createdAt.localeCompare(b.createdAt);
  });

  return {
    key,
    kind,
    normalizedName,
    subjects: sorted,
    recommendedKeepId: sorted[0].id,
  };
}

function mergeLocations(
  keepLocs?: PlaceLocation[],
  dropLocs?: PlaceLocation[]
): PlaceLocation[] | undefined {
  const combined: PlaceLocation[] = [...(keepLocs ?? [])];
  const seen = new Set(combined.map((l) => l.address.trim().toLowerCase()));
  for (const loc of dropLocs ?? []) {
    const norm = loc.address.trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    combined.push({ ...loc, sortOrder: combined.length });
  }
  return combined.length > 0 ? combined : undefined;
}

export function applyLocalSubjectMerge(
  data: AppDataState,
  keepId: string,
  dropId: string,
  actor: MemberId,
  now: string
): AppDataState {
  if (keepId === dropId) return data;
  const keep = data.subjects.find((s) => s.id === keepId);
  const drop = data.subjects.find((s) => s.id === dropId);
  if (!keep || !drop) return data;

  const mergedTagIds = Array.from(new Set([...keep.tagIds, ...drop.tagIds]));
  const mergedLocations = mergeLocations(keep.locations, drop.locations);
  const mergedPhotos = [...(keep.photos ?? []), ...(drop.photos ?? [])].slice(0, 3).map((p, idx) => ({
    ...p,
    entityId: keep.id,
    sortOrder: idx,
  }));

  const updatedKeep: SubjectRecord = {
    ...keep,
    tagIds: mergedTagIds,
    parentPlaceId: keep.parentPlaceId || (drop.parentPlaceId !== keep.id ? drop.parentPlaceId : undefined),
    location: keep.location || mergedLocations?.[0]?.address || drop.location,
    locations: mergedLocations,
    notes: keep.notes?.trim() ? keep.notes : drop.notes,
    tmdbId: keep.tmdbId ?? drop.tmdbId,
    tmdbMediaType: keep.tmdbMediaType ?? drop.tmdbMediaType,
    releaseYear: keep.releaseYear ?? drop.releaseYear,
    posterPath: keep.posterPath ?? drop.posterPath,
    photos: mergedPhotos.length > 0 ? mergedPhotos : keep.photos,
    updatedBy: actor,
    updatedAt: now,
  };

  return {
    ...data,
    subjects: data.subjects
      .filter((s) => s.id !== dropId)
      .map((s) => {
        if (s.id === keepId) return updatedKeep;
        if (s.parentPlaceId === dropId) {
          return { ...s, parentPlaceId: keepId, updatedBy: actor, updatedAt: now };
        }
        return s;
      }),
    reviews: data.reviews.map((r) =>
      r.subjectId === dropId
        ? { ...r, subjectId: keepId, subjectName: updatedKeep.name, updatedBy: actor, updatedAt: now }
        : r
    ),
    preferences: data.preferences.map((p) =>
      p.subjectId === dropId
        ? { ...p, subjectId: keepId, subjectName: updatedKeep.name, updatedBy: actor, updatedAt: now }
        : p
    ),
    events: data.events.map((e) => {
      const nextPlaceId = e.placeId === dropId ? keepId : e.placeId;
      const nextSubjectId = e.subjectId === dropId ? keepId : e.subjectId;
      if (nextPlaceId === e.placeId && nextSubjectId === e.subjectId) return e;
      return {
        ...e,
        placeId: nextPlaceId,
        subjectId: nextSubjectId,
        subjectName: nextSubjectId === keepId ? updatedKeep.name : e.subjectName,
        updatedBy: actor,
        updatedAt: now,
      };
    }),
  };
}
