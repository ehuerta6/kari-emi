import type { EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';

export function normalizeSubjectMatchKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findExactSubjectMatches(
  subjects: SubjectRecord[],
  name: string,
  filterKind?: string
): SubjectRecord[] {
  const key = normalizeSubjectMatchKey(name);
  if (!key) return [];
  return subjects.filter(
    (s) =>
      (!filterKind || s.kind === filterKind) &&
      normalizeSubjectMatchKey(s.name) === key
  );
}

export function getSubjectPlaceContext(
  subject: SubjectRecord,
  subjectMap: Map<string, SubjectRecord>
): string | undefined {
  if (subject.parentPlaceId) {
    return subjectMap.get(subject.parentPlaceId)?.name;
  }
  if (subject.kind === 'place') {
    return subject.locations?.[0]?.label;
  }
  return undefined;
}

/**
 * Resolves an unlinked review (no `subjectId`) to a catalog `SubjectRecord`
 * only when the match is unambiguous:
 * 1. Exactly one subject in the catalog has the same normalized name, OR
 * 2. Multiple subjects share the name (e.g. "Panecitos" at two restaurants),
 *    and the review's linked event has a `placeId` matching one of them.
 */
export function resolveUnambiguousSubjectMatch(
  review: ReviewRecord,
  subjects: SubjectRecord[],
  eventMap: Map<string, EventRecord>
): SubjectRecord | null {
  if (review.subjectId) return null;
  const matches = findExactSubjectMatches(subjects, review.subjectName);
  if (matches.length === 1) return matches[0];
  if (matches.length > 1 && review.eventId) {
    const linkedEvent = eventMap.get(review.eventId);
    if (linkedEvent?.placeId) {
      const placeMatches = matches.filter(
        (m) => m.id === linkedEvent.placeId || m.parentPlaceId === linkedEvent.placeId
      );
      if (placeMatches.length === 1) return placeMatches[0];
    }
  }
  return null;
}

export function reviewGroupKey(review: ReviewRecord): string {
  if (review.subjectId) return 'sub:' + review.subjectId;
  if (!review.eventId) return 'review:' + review.id;
  return JSON.stringify([review.eventId, normalizeSubjectMatchKey(review.subjectName)]);
}

export interface SideBySideReviewGroup {
  key: string;
  subjectName: string;
  subjectId?: string;
  eventId?: string;
  latestDate: string;
  tagIds: string[];
  kariReviews: ReviewRecord[];
  emiReviews: ReviewRecord[];
  unlinkedReviews: ReviewRecord[];
  ambiguousCandidates: SubjectRecord[];
}

export function groupSideBySideReviews(
  reviews: ReviewRecord[],
  subjects: SubjectRecord[],
  eventMap: Map<string, EventRecord>,
  subjectMap: Map<string, SubjectRecord>
): SideBySideReviewGroup[] {
  const groupMap = new Map<string, SideBySideReviewGroup>();

  for (const rev of reviews) {
    const effectiveSubjectId = rev.subjectId;
    const resolvedSub = effectiveSubjectId ? subjectMap.get(effectiveSubjectId) : undefined;
    const key = reviewGroupKey(rev);
    let group = groupMap.get(key);
    if (!group) {
      const suggested = resolveUnambiguousSubjectMatch(rev, subjects, eventMap);
      const ambiguousCandidates = !effectiveSubjectId
        ? findExactSubjectMatches(subjects, rev.subjectName)
        : [];
      if (suggested) ambiguousCandidates.sort((a, b) => Number(b === suggested) - Number(a === suggested));
      group = {
        key,
        subjectName: resolvedSub?.name ?? rev.subjectName,
        subjectId: effectiveSubjectId,
        eventId: rev.eventId,
        latestDate: rev.date,
        tagIds: [...rev.tagIds],
        kariReviews: [],
        emiReviews: [],
        unlinkedReviews: [],
        ambiguousCandidates,
      };
      groupMap.set(key, group);
    } else {
      if (rev.date > group.latestDate) group.latestDate = rev.date;
      if (rev.eventId !== group.eventId) group.eventId = undefined;
      for (const tid of rev.tagIds) {
        if (!group.tagIds.includes(tid)) group.tagIds.push(tid);
      }
    }

    if (!rev.subjectId) {
      group.unlinkedReviews.push(rev);
    }

    if (rev.authorId === 'kari') {
      group.kariReviews.push(rev);
    } else {
      group.emiReviews.push(rev);
    }
  }

  return Array.from(groupMap.values()).sort((a, b) =>
    b.latestDate.localeCompare(a.latestDate)
  );
}
