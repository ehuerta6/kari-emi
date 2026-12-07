import type {
  AppDataState,
  EventRecord,
  MemberId,
  PlaceLocation,
  ReviewBucket,
  ReviewRecord,
  SubjectRecord,
  TryStatus,
  WishlistRecord,
  WishlistStatus,
} from '../types/domain';
import { getEventCalendarDate } from './dates';

export function getPlaceLocations(
  subject: Pick<SubjectRecord, 'location' | 'locations'>
): PlaceLocation[] {
  if (subject.locations && subject.locations.length > 0) {
    return subject.locations;
  }
  const primary = subject.location?.trim();
  if (primary) {
    return [{ id: 'primary', address: primary, sortOrder: 0 }];
  }
  return [];
}

export function isMovieSubject(
  subject: Pick<SubjectRecord, 'kind' | 'posterPath' | 'tmdbId'>,
  getReviewBucket: (slug?: string) => ReviewBucket
): boolean {
  return Boolean(
    subject.posterPath || subject.tmdbId || getReviewBucket(subject.kind) === 'movies'
  );
}

export function matchesSubjectQuery(
  subject: SubjectRecord,
  rawQuery: string,
  tagNameMap?: Map<string, string>
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  if (subject.name.toLowerCase().includes(q)) return true;
  if (subject.notes?.toLowerCase().includes(q)) return true;
  if (subject.location?.toLowerCase().includes(q)) return true;
  if (subject.releaseYear !== undefined && String(subject.releaseYear).includes(q)) return true;

  if (
    subject.locations?.some(
      (loc) =>
        loc.address.toLowerCase().includes(q) ||
        (loc.label ? loc.label.toLowerCase().includes(q) : false)
    )
  ) {
    return true;
  }

  if (
    tagNameMap &&
    subject.tagIds.some((id) => tagNameMap.get(id)?.toLowerCase().includes(q))
  ) {
    return true;
  }

  return false;
}

/**
 * Hides "reserved" status from the gift recipient so surprises stay intact.
 */
export function getVisibleWishlistStatus(
  item: Pick<WishlistRecord, 'status' | 'recipientId'>,
  currentUserId: MemberId | null
): WishlistStatus {
  if (currentUserId === item.recipientId && item.status === 'reserved') {
    return 'pending';
  }
  return item.status;
}

/**
 * Checks whether a calendar date (`YYYY-MM-DD`) or ISO timestamp belongs to `year`
 * in the user's local timezone without UTC Dec-31 drift.
 */
export function matchesLocalYear(value: string | undefined, year: number): boolean {
  if (!value) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return Number.parseInt(value.slice(0, 4), 10) === year;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getFullYear() === year;
}

/**
 * Splits pending events into scheduled plans (have a date/time, ascending) and
 * undated "Someday" ideas (newest first).
 */
export function splitPendingEvents(events: EventRecord[]): {
  scheduled: EventRecord[];
  ideas: EventRecord[];
} {
  const scheduled: EventRecord[] = [];
  const ideas: EventRecord[] = [];

  for (const ev of events) {
    if (getEventCalendarDate(ev)) {
      scheduled.push(ev);
    } else {
      ideas.push(ev);
    }
  }

  scheduled.sort((a, b) => getEventCalendarDate(a).localeCompare(getEventCalendarDate(b)));
  ideas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { scheduled, ideas };
}

/**
 * Finds the most recent existing review by the same author for the given subject
 * (matching by `subjectId` or case-insensitive trimmed `subjectName`).
 * Never matches reviews written by the other partner.
 */
export function findDuplicateAuthorReview(
  reviews: ReviewRecord[],
  authorId: MemberId,
  subjectId: string,
  subjectName: string,
  excludeReviewId?: string
): ReviewRecord | undefined {
  const cleanName = subjectName.trim().toLowerCase();
  if (!subjectId && !cleanName) return undefined;

  const matching = reviews.filter((rev) => {
    if (rev.id === excludeReviewId) return false;
    if (rev.authorId !== authorId) return false;
    if (subjectId && rev.subjectId) {
      return rev.subjectId === subjectId;
    }
    if (cleanName && rev.subjectName.trim().toLowerCase() === cleanName) {
      return true;
    }
    return false;
  });

  if (matching.length === 0) return undefined;
  return matching.sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
  )[0];
}

/**
 * Sorts subjects newest first using their editable date if present, else creation time.
 */
export function sortSubjectsNewestFirst(subjects: SubjectRecord[]): SubjectRecord[] {
  return [...subjects].sort((a, b) => {
    const ka = a.date ? `${a.date}T99:99:99Z` : a.createdAt;
    const kb = b.date ? `${b.date}T99:99:99Z` : b.createdAt;
    const cmp = kb.localeCompare(ka);
    if (cmp !== 0) return cmp;
    return b.createdAt.localeCompare(a.createdAt) || b.updatedAt.localeCompare(a.updatedAt);
  });
}

/**
 * Sorts events newest first using their calendar date if present, else creation time.
 */
export function sortEventsNewestFirst(events: EventRecord[]): EventRecord[] {
  return [...events].sort((a, b) => {
    const da = getEventCalendarDate(a);
    const db = getEventCalendarDate(b);
    const ka = da ? `${da}T99:99:99Z` : a.createdAt;
    const kb = db ? `${db}T99:99:99Z` : b.createdAt;
    const cmp = kb.localeCompare(ka);
    if (cmp !== 0) return cmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export interface CoupleRecapHighlight {
  subjectName: string;
  subjectId?: string;
  avgRating: number;
  diff: number;
  kariRating: number;
  emiRating: number;
}

export interface CoupleRecapStats {
  year: number;
  completedEventsCount: number;
  newPlacesCount: number;
  moviesWatchedCount: number;
  wantToTryCount: number;
  topRatedTogether: CoupleRecapHighlight | null;
  biggestDisagreement: CoupleRecapHighlight | null;
}

export function computeCoupleRecap(
  data: AppDataState,
  getReviewBucket: (slug?: string) => ReviewBucket,
  year = new Date().getFullYear()
): CoupleRecapStats {
  const completedEventsCount = data.events.filter(
    (e) => e.status === 'done' && matchesLocalYear(e.date ?? e.startsAt, year)
  ).length;

  const newPlacesCount = data.subjects.filter(
    (s) =>
      s.kind === 'place' &&
      s.tryStatus !== 'want_to_try' &&
      matchesLocalYear(s.date ?? s.createdAt, year)
  ).length;

  const moviesWatchedCount = data.subjects.filter(
    (s) =>
      isMovieSubject(s, getReviewBucket) &&
      s.tryStatus !== 'want_to_try' &&
      matchesLocalYear(s.date ?? s.createdAt, year)
  ).length;

  const wantToTryCount = data.subjects.filter((s) => s.tryStatus === 'want_to_try').length;

  // Group rated reviews from `year` by subjectId (or normalized subjectName) to compare Kari vs Emi
  const bySubject = new Map<
    string,
    { subjectName: string; subjectId?: string; kari?: number; emi?: number }
  >();

  const sortedReviews = [...data.reviews]
    .filter((rev) => matchesLocalYear(rev.date, year))
    .sort((a, b) => b.date.localeCompare(a.date));

  for (const rev of sortedReviews) {
    if (rev.rating === undefined) continue;
    const key = rev.subjectId ?? `name:${rev.subjectName.trim().toLowerCase()}`;
    const entry = bySubject.get(key) ?? {
      subjectName: rev.subjectName,
      subjectId: rev.subjectId,
    };
    if (rev.authorId === 'kari' && entry.kari === undefined) entry.kari = rev.rating;
    if (rev.authorId === 'emi' && entry.emi === undefined) entry.emi = rev.rating;
    bySubject.set(key, entry);
  }

  let topRatedTogether: CoupleRecapHighlight | null = null;
  let biggestDisagreement: CoupleRecapHighlight | null = null;

  for (const entry of bySubject.values()) {
    if (entry.kari === undefined || entry.emi === undefined) continue;
    const avgRating = Number(((entry.kari + entry.emi) / 2).toFixed(2));
    const diff = Number(Math.abs(entry.kari - entry.emi).toFixed(1));
    const candidate: CoupleRecapHighlight = {
      subjectName: entry.subjectName,
      subjectId: entry.subjectId,
      avgRating,
      diff,
      kariRating: entry.kari,
      emiRating: entry.emi,
    };

    if (
      !topRatedTogether ||
      candidate.avgRating > topRatedTogether.avgRating ||
      (candidate.avgRating === topRatedTogether.avgRating &&
        candidate.diff < topRatedTogether.diff)
    ) {
      topRatedTogether = candidate;
    }

    if (
      diff > 0 &&
      (!biggestDisagreement ||
        candidate.diff > biggestDisagreement.diff ||
        (candidate.diff === biggestDisagreement.diff &&
          candidate.avgRating > biggestDisagreement.avgRating))
    ) {
      biggestDisagreement = candidate;
    }
  }

  return {
    year,
    completedEventsCount,
    newPlacesCount,
    moviesWatchedCount,
    wantToTryCount,
    topRatedTogether,
    biggestDisagreement,
  };
}

export type DatePickerMode = 'all' | 'places' | 'want_to_try' | 'movies' | 'plans';

export interface DateIdeaCandidate {
  id: string;
  kind: 'subject' | 'event';
  title: string;
  subtitle?: string;
  subjectId?: string;
  eventId?: string;
  tryStatus?: TryStatus;
}

export function getDateIdeaCandidates(
  data: AppDataState,
  options: {
    mode: DatePickerMode;
    tagId?: string;
    getReviewBucket: (slug?: string) => ReviewBucket;
  }
): DateIdeaCandidate[] {
  const { mode, tagId, getReviewBucket } = options;
  const matchesTag = (tagIds: string[]) => !tagId || tagIds.includes(tagId);
  const candidates: DateIdeaCandidate[] = [];

  if (mode === 'all' || mode === 'places' || mode === 'want_to_try' || mode === 'movies') {
    for (const sub of data.subjects) {
      if (!matchesTag(sub.tagIds)) continue;
      const isMovie = isMovieSubject(sub, getReviewBucket);
      const isPlace = sub.kind === 'place';
      const isWant = sub.tryStatus === 'want_to_try';

      if (mode === 'places' && !isPlace) continue;
      if (mode === 'movies' && !isMovie) continue;
      if (mode === 'want_to_try' && !isWant) continue;
      if (mode === 'all' && !isPlace && !isMovie && !isWant) continue;

      const locations = isPlace ? getPlaceLocations(sub) : [];
      const subtitle = isMovie
        ? sub.releaseYear
          ? `${sub.releaseYear}${isWant ? ' · Want to watch' : ''}`
          : isWant
            ? 'Want to watch'
            : 'Movie / Show'
        : locations.length > 1
          ? `${locations[0].label || locations[0].address} (+${locations.length - 1} more)`
          : locations[0]?.address ?? (isWant ? 'Want to try' : sub.notes);

      candidates.push({
        id: `subject:${sub.id}`,
        kind: 'subject',
        title: sub.name,
        subtitle,
        subjectId: sub.id,
        tryStatus: sub.tryStatus,
      });
    }
  }

  if (mode === 'all' || mode === 'plans') {
    for (const ev of data.events) {
      if (ev.status !== 'pending') continue;
      if (!matchesTag(ev.tagIds)) continue;
      candidates.push({
        id: `event:${ev.id}`,
        kind: 'event',
        title: ev.title,
        subtitle: ev.notes || (ev.date ? `Planned for ${ev.date}` : 'Someday idea'),
        eventId: ev.id,
      });
    }
  }

  return candidates;
}

export function pickRandomDateIdea(
  data: AppDataState,
  options: {
    mode: DatePickerMode;
    tagId?: string;
    excludeId?: string;
    getReviewBucket: (slug?: string) => ReviewBucket;
    random?: () => number;
  }
): DateIdeaCandidate | null {
  const all = getDateIdeaCandidates(data, options);
  if (all.length === 0) return null;
  const pool =
    options.excludeId && all.length > 1
      ? all.filter((item) => item.id !== options.excludeId)
      : all;
  const rng = options.random ?? Math.random;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[idx] ?? null;
}
