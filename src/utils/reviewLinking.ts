import type { EventRecord, ReviewRecord, SubjectRecord } from '../types/domain';
import { getEventCalendarDate } from './dates';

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

export interface ReviewVisitRow {
  key: string;
  eventId?: string;
  eventTitle?: string;
  date: string;
  kariReviews: ReviewRecord[];
  emiReviews: ReviewRecord[];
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

/**
 * Pairs Kari's and Emi's reviews horizontally by shared visit/event (or calendar date
 * when no event is linked), so multi-day trips and repeat visits align 1-to-1 per row
 * instead of stacking one partner against a single giant empty box.
 */
export function pairGroupVisitRows(
  group: SideBySideReviewGroup,
  eventMap: Map<string, EventRecord>
): ReviewVisitRow[] {
  const rowMap = new Map<string, ReviewVisitRow>();
  const combined = [...group.kariReviews, ...group.emiReviews].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  for (const rev of combined) {
    const linkedEvent = rev.eventId ? eventMap.get(rev.eventId) : undefined;
    const rowKey = rev.eventId ? `evt:${rev.eventId}` : `date:${rev.date}`;
    let row = rowMap.get(rowKey);
    if (!row) {
      const eventDate = linkedEvent ? getEventCalendarDate(linkedEvent) : '';
      row = {
        key: rowKey,
        eventId: rev.eventId,
        eventTitle: linkedEvent?.title,
        date: eventDate || rev.date,
        kariReviews: [],
        emiReviews: [],
      };
      rowMap.set(rowKey, row);
    } else if (rev.date > row.date) {
      row.date = rev.date;
    }

    if (rev.authorId === 'kari') {
      row.kariReviews.push(rev);
    } else {
      row.emiReviews.push(rev);
    }
  }

  return Array.from(rowMap.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function getMemberAverageRating(reviews: ReviewRecord[]): number | undefined {
  const rated = reviews
    .map((r) => r.rating)
    .filter((n): n is number => typeof n === 'number');
  if (rated.length === 0) return undefined;
  const avg = rated.reduce((sum, n) => sum + n, 0) / rated.length;
  return Math.round(avg * 10) / 10;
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
    const linkedEvent = rev.eventId ? eventMap.get(rev.eventId) : undefined;
    const key = reviewGroupKey(rev);
    let group = groupMap.get(key);

    // Inherit canonical tags from Subject first (anti-tag-bloat), then legacy review/event tags
    const inheritedTags: string[] = [];
    const pushUnique = (ids?: string[]) => {
      if (!ids) return;
      for (const tid of ids) {
        if (!inheritedTags.includes(tid)) inheritedTags.push(tid);
      }
    };
    if (resolvedSub) {
      pushUnique(resolvedSub.tagIds);
    } else {
      pushUnique(rev.tagIds);
      pushUnique(linkedEvent?.tagIds);
    }

    if (!group) {
      const suggested = resolveUnambiguousSubjectMatch(rev, subjects, eventMap);
      const ambiguousCandidates = !effectiveSubjectId
        ? findExactSubjectMatches(subjects, rev.subjectName)
        : [];
      if (suggested) {
        ambiguousCandidates.sort((a, b) => Number(b === suggested) - Number(a === suggested));
      }
      group = {
        key,
        subjectName: resolvedSub?.name ?? rev.subjectName,
        subjectId: effectiveSubjectId,
        eventId: rev.eventId,
        latestDate: rev.date,
        tagIds: inheritedTags,
        kariReviews: [],
        emiReviews: [],
        unlinkedReviews: [],
        ambiguousCandidates,
      };
      groupMap.set(key, group);
    } else {
      if (rev.date > group.latestDate) group.latestDate = rev.date;
      if (rev.eventId !== group.eventId) group.eventId = undefined;
      for (const tid of inheritedTags) {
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
