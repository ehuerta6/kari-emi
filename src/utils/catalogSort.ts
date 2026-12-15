import type { EventRecord, MemberId, ReviewRecord, SubjectRecord } from '../types/domain';
import { getLatestReviewByAuthor } from './subjects';

export type MovieSortMode = 'recent' | 'highest_rated' | 'az' | 'release_year';
export type PlaceSortMode = 'recent' | 'highest_rated' | 'most_visited' | 'az';

export interface SubjectRatingSummary {
  kariRating?: number;
  emiRating?: number;
  reviewCount: number;
  consensus: { label: string; tone: 'warm' | 'blue' } | null;
}

export function computeSubjectRatingSummary(
  subjectId: string,
  allReviews: ReviewRecord[]
): SubjectRatingSummary {
  const matching = allReviews.filter((r) => r.subjectId === subjectId);
  const kariLatest = getLatestReviewByAuthor(matching, 'kari');
  const emiLatest = getLatestReviewByAuthor(matching, 'emi');

  const kariRating = typeof kariLatest?.rating === 'number' ? kariLatest.rating : undefined;
  const emiRating = typeof emiLatest?.rating === 'number' ? emiLatest.rating : undefined;

  let consensus: { label: string; tone: 'warm' | 'blue' } | null = null;
  if (kariRating !== undefined && emiRating !== undefined) {
    if (kariRating >= 4 && emiRating >= 4) {
      consensus = { label: 'Both loved it', tone: 'warm' };
    } else if (Math.abs(kariRating - emiRating) >= 1.5) {
      consensus = { label: 'Split take', tone: 'blue' };
    }
  }

  return {
    kariRating,
    emiRating,
    reviewCount: matching.length,
    consensus,
  };
}

function recencyKey(subject: SubjectRecord): string {
  return subject.date || subject.updatedAt || '';
}

function highestIndividualRating(subjectId: string, reviews: ReviewRecord[]): number {
  const { kariRating, emiRating } = computeSubjectRatingSummary(subjectId, reviews);
  return Math.max(kariRating ?? -1, emiRating ?? -1);
}

export function getCompletedVisitCounts(events: EventRecord[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.status !== 'done') continue;
    for (const id of new Set([event.placeId, event.subjectId, ...(event.itemIds ?? [])])) {
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

export function sortMovies(
  movies: SubjectRecord[],
  sortMode: MovieSortMode,
  allReviews: ReviewRecord[]
): SubjectRecord[] {
  const copy = [...movies];
  if (sortMode === 'az') {
    return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (sortMode === 'release_year') {
    return copy.sort((a, b) => {
      const ya = a.releaseYear ?? -1;
      const yb = b.releaseYear ?? -1;
      if (ya !== yb) return yb - ya;
      return a.name.localeCompare(b.name);
    });
  }
  if (sortMode === 'highest_rated') {
    const scoreMap = new Map<string, number>();
    for (const m of copy) {
      scoreMap.set(m.id, highestIndividualRating(m.id, allReviews));
    }
    return copy.sort((a, b) => {
      const sa = scoreMap.get(a.id) ?? -1;
      const sb = scoreMap.get(b.id) ?? -1;
      if (sa !== sb) return sb - sa;
      return recencyKey(b).localeCompare(recencyKey(a));
    });
  }
  return copy.sort((a, b) => recencyKey(b).localeCompare(recencyKey(a)));
}

export function sortPlaces(
  places: SubjectRecord[],
  sortMode: PlaceSortMode,
  allReviews: ReviewRecord[],
  allEvents: EventRecord[]
): SubjectRecord[] {
  const copy = [...places];
  if (sortMode === 'az') {
    return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (sortMode === 'most_visited') {
    const visitCounts = getCompletedVisitCounts(allEvents);
    return copy.sort((a, b) => {
      const va = visitCounts.get(a.id) ?? 0;
      const vb = visitCounts.get(b.id) ?? 0;
      if (va !== vb) return vb - va;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  }
  if (sortMode === 'highest_rated') {
    const scoreMap = new Map<string, number>();
    for (const p of copy) {
      scoreMap.set(p.id, highestIndividualRating(p.id, allReviews));
    }
    return copy.sort((a, b) => {
      const sa = scoreMap.get(a.id) ?? -1;
      const sb = scoreMap.get(b.id) ?? -1;
      if (sa !== sb) return sb - sa;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  }
  return copy.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export interface ReviewCompareCounts {
  all: number;
  both: number;
  missing_mine: number;
  waiting: number;
}

export function computeReviewCompareCounts(
  reviews: ReviewRecord[],
  currentUserId: MemberId | null
): ReviewCompareCounts {
  const groups = new Map<string, { hasKari: boolean; hasEmi: boolean }>();
  for (const rev of reviews) {
    const key = rev.subjectId
      ? `sub:${rev.subjectId}`
      : `name:${rev.subjectName.trim().toLowerCase()}`;
    const entry = groups.get(key) ?? { hasKari: false, hasEmi: false };
    if (rev.authorId === 'kari') entry.hasKari = true;
    else entry.hasEmi = true;
    groups.set(key, entry);
  }

  let both = 0;
  let waiting = 0;
  let missing_mine = 0;

  for (const { hasKari, hasEmi } of groups.values()) {
    const hasBoth = hasKari && hasEmi;
    if (hasBoth) {
      both += 1;
    } else {
      waiting += 1;
      if (!currentUserId) {
        missing_mine += 1;
      } else if (currentUserId === 'kari' ? hasEmi && !hasKari : hasKari && !hasEmi) {
        missing_mine += 1;
      }
    }
  }

  return {
    all: groups.size,
    both,
    missing_mine,
    waiting,
  };
}
