import { reviewGroupKey } from './reviewLinking';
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
  const clean = value?.trim();
  if (!clean) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return Number.parseInt(clean.slice(0, 4), 10) === year;
  }
  const parsed = new Date(clean);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getFullYear() === year;
}

function normalizeNameForMatch(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Converts a local calendar date (`YYYY-MM-DD`) to local end-of-day epoch ms, or
 * parses an ISO timestamp to epoch ms, so dated items on today's local day never
 * lose to UTC-rollover timestamps created the same evening.
 */
function toRecencyEpochMs(calendarDate: string | undefined, fallbackIso: string | undefined): number {
  const cleanDate = calendarDate?.trim();
  if (cleanDate && /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const [y, m, d] = cleanDate.split('-').map(Number);
    return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  }
  if (fallbackIso) {
    const parsed = Date.parse(fallbackIso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function compareIsoDesc(a: string | undefined, b: string | undefined): number {
  const sa = a ?? '';
  const sb = b ?? '';
  if (sa === sb) return 0;
  return sb > sa ? 1 : -1;
}

/**
 * Splits pending events into scheduled plans (have a valid calendar date, ascending)
 * and undated "Someday" ideas (newest first).
 */
export function splitPendingEvents(events: EventRecord[]): {
  scheduled: EventRecord[];
  ideas: EventRecord[];
} {
  const scheduled: EventRecord[] = [];
  const ideas: EventRecord[] = [];

  for (const ev of events) {
    const calDate = getEventCalendarDate(ev).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(calDate)) {
      scheduled.push(ev);
    } else {
      ideas.push(ev);
    }
  }

  scheduled.sort((a, b) => {
    const da = getEventCalendarDate(a);
    const db = getEventCalendarDate(b);
    if (da !== db) return da < db ? -1 : 1;
    const timeA = a.startsAt ? Date.parse(a.startsAt) : Number.NaN;
    const timeB = b.startsAt ? Date.parse(b.startsAt) : Number.NaN;
    if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) return timeA - timeB;
    if (Number.isFinite(timeA) !== Number.isFinite(timeB)) return Number.isFinite(timeA) ? 1 : -1;
    return compareIsoDesc(a.createdAt, b.createdAt);
  });
  ideas.sort((a, b) => compareIsoDesc(a.createdAt, b.createdAt));

  return { scheduled, ideas };
}

/**
 * Finds the most recent existing review by the same author for the given subject
 * (matching by `subjectId` when both have IDs, or normalized `subjectName` otherwise).
 * Never matches reviews written by the other partner.
 */
export function findDuplicateAuthorReview(
  reviews: ReviewRecord[],
  authorId: MemberId,
  subjectId: string,
  subjectName: string,
  excludeReviewId?: string
): ReviewRecord | undefined {
  const cleanName = normalizeNameForMatch(subjectName);
  if (!subjectId && !cleanName) return undefined;

  const matching = reviews.filter((rev) => {
    if (rev.id === excludeReviewId) return false;
    if (rev.authorId !== authorId) return false;
    if (subjectId && rev.subjectId) {
      return rev.subjectId === subjectId;
    }
    if (cleanName && normalizeNameForMatch(rev.subjectName) === cleanName) {
      return true;
    }
    return false;
  });

  if (matching.length === 0) return undefined;
  return matching.sort(
    (a, b) =>
      compareIsoDesc(a.date, b.date) ||
      compareIsoDesc(a.updatedAt, b.updatedAt) ||
      compareIsoDesc(a.createdAt, b.createdAt)
  )[0];
}

/**
 * Returns the newest review written by `authorId` from a list of reviews
 * (so rewatches / revisits always display the most recent rating).
 */
export function getLatestReviewByAuthor(
  reviews: ReviewRecord[],
  authorId: MemberId
): ReviewRecord | undefined {
  const byAuthor = reviews.filter((r) => r.authorId === authorId);
  if (byAuthor.length === 0) return undefined;
  return byAuthor.sort(
    (a, b) =>
      compareIsoDesc(a.date, b.date) ||
      compareIsoDesc(a.updatedAt, b.updatedAt) ||
      compareIsoDesc(a.createdAt, b.createdAt)
  )[0];
}

/**
 * Computes the automatic review date when the user has not manually edited the date.
 * Precedence: linked event date > linked subject date > fallback (today).
 */
export function resolveAutoReviewDate(options: {
  eventDate?: string;
  subjectDate?: string;
  fallbackDate: string;
}): string {
  const ev = options.eventDate?.trim();
  if (ev && /^\d{4}-\d{2}-\d{2}$/.test(ev)) return ev;
  const sub = options.subjectDate?.trim();
  if (sub && /^\d{4}-\d{2}-\d{2}$/.test(sub)) return sub;
  return options.fallbackDate;
}

/**
 * Sorts subjects newest first using local calendar date if present, else creation time.
 */
export function sortSubjectsNewestFirst(subjects: SubjectRecord[]): SubjectRecord[] {
  return [...subjects].sort((a, b) => {
    const diff =
      toRecencyEpochMs(b.date, b.createdAt) - toRecencyEpochMs(a.date, a.createdAt);
    if (diff !== 0) return diff;
    return compareIsoDesc(a.createdAt, b.createdAt) || compareIsoDesc(a.updatedAt, b.updatedAt);
  });
}

/**
 * Sorts events newest first using local calendar date if present, else creation time.
 */
export function sortEventsNewestFirst(events: EventRecord[]): EventRecord[] {
  return [...events].sort((a, b) => {
    const diff =
      toRecencyEpochMs(getEventCalendarDate(b), b.createdAt) -
      toRecencyEpochMs(getEventCalendarDate(a), a.createdAt);
    if (diff !== 0) return diff;
    return compareIsoDesc(a.createdAt, b.createdAt) || compareIsoDesc(a.updatedAt, b.updatedAt);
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

export interface TasteMatchResult {
  score: number;
  sharedCount: number;
  label: string;
}

/**
 * Computes a Beli / Spotify-Blend style Taste Compatibility % across items
 * rated by both Kari and Emi (0.5–5.0 scale).
 */
export function computeTasteMatch(reviews: ReviewRecord[]): TasteMatchResult | null {
  const bySubject = new Map<string, { kari?: number; emi?: number }>();
  const sorted = [...reviews].sort((a, b) => compareIsoDesc(a.date, b.date));
  for (const rev of sorted) {
    if (rev.rating === undefined) continue;
    const key = reviewGroupKey(rev);
    const entry = bySubject.get(key) ?? {};
    if (rev.authorId === 'kari' && entry.kari === undefined) entry.kari = rev.rating;
    if (rev.authorId === 'emi' && entry.emi === undefined) entry.emi = rev.rating;
    bySubject.set(key, entry);
  }

  let totalDiff = 0;
  let sharedCount = 0;
  for (const entry of bySubject.values()) {
    if (entry.kari === undefined || entry.emi === undefined) continue;
    totalDiff += Math.abs(entry.kari - entry.emi);
    sharedCount += 1;
  }

  if (sharedCount === 0) return null;
  const meanDiff = totalDiff / sharedCount;
  const score = Math.max(0, Math.min(100, Math.round(100 - (meanDiff / 4.5) * 100)));
  const label =
    score >= 90
      ? 'Same wavelength'
      : score >= 78
        ? 'Strong overlap'
        : score >= 62
          ? 'Fun debates'
          : 'Opposites attract';

  return { score, sharedCount, label };
}

export interface MemberFavoriteItem {
  subjectKey: string;
  subjectId?: string;
  subjectName: string;
  rating: number;
  posterPath?: string;
  photoUrl?: string;
  kind?: string;
}

export interface MemberTasteProfile {
  averageRating: number | null;
  ratedCount: number;
  archetype: string | null;
  /** 10 buckets corresponding to 0.5, 1.0, 1.5, ..., 5.0 */
  distribution: number[];
  topFavorites: MemberFavoriteItem[];
}

export function computeMemberTasteProfile(
  reviews: ReviewRecord[],
  subjectMap: Map<string, SubjectRecord>,
  memberId: MemberId
): MemberTasteProfile {
  const distribution = Array.from({ length: 10 }, () => 0);
  const memberRated = reviews
    .filter((r) => r.authorId === memberId && r.rating !== undefined)
    .sort((a, b) => compareIsoDesc(a.date, b.date));

  if (memberRated.length === 0) {
    return {
      averageRating: null,
      ratedCount: 0,
      archetype: null,
      distribution,
      topFavorites: [],
    };
  }

  let sum = 0;
  const bestBySubject = new Map<string, MemberFavoriteItem>();

  for (const rev of memberRated) {
    const rating = rev.rating!;
    sum += rating;
    const bucketIdx = Math.max(0, Math.min(9, Math.round(rating * 2) - 1));
    distribution[bucketIdx] += 1;

    const key = reviewGroupKey(rev);
    const prev = bestBySubject.get(key);
    if (!prev || rating > prev.rating) {
      const sub = rev.subjectId ? subjectMap.get(rev.subjectId) : undefined;
      bestBySubject.set(key, {
        subjectKey: key,
        subjectId: sub?.id ?? rev.subjectId,
        subjectName: sub?.name ?? rev.subjectName,
        rating,
        posterPath: sub?.posterPath,
        photoUrl: sub?.photos?.[0]?.url,
        kind: sub?.kind,
      });
    }
  }

  const averageRating = Number((sum / memberRated.length).toFixed(2));
  const variance =
    memberRated.reduce((acc, r) => acc + Math.pow((r.rating ?? averageRating) - averageRating, 2), 0) /
    memberRated.length;
  const stdDev = Math.sqrt(variance);

  const archetype =
    memberRated.length < 3
      ? 'Just getting started'
      : averageRating >= 4.4
        ? 'Generous romantic'
        : averageRating <= 3.4
          ? 'Tough critic'
          : stdDev >= 0.95
            ? 'Hot-take hunter'
            : 'Balanced palate';

  const topFavorites = Array.from(bestBySubject.values())
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 4);

  return {
    averageRating,
    ratedCount: memberRated.length,
    archetype,
    distribution,
    topFavorites,
  };
}

/**
 * Returns a human-friendly birthday countdown string for a `YYYY-MM-DD` birthday,
 * or null if missing/invalid.
 */
export function getBirthdayCountdown(birthday: string | undefined, now = new Date()): string | null {
  if (!birthday) return null;
  const match = birthday.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const todayMidday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  let next = new Date(now.getFullYear(), month, day, 12, 0, 0);
  if (next.getTime() < todayMidday.getTime()) {
    next = new Date(now.getFullYear() + 1, month, day, 12, 0, 0);
  }
  const diffDays = Math.round((next.getTime() - todayMidday.getTime()) / 86_400_000);
  if (diffDays === 0) return 'Birthday today!';
  if (diffDays === 1) return 'Birthday tomorrow!';
  if (diffDays <= 60) return `Birthday in ${diffDays}d`;
  const formatted = next.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${formatted} · ${diffDays}d`;
}

export function computeCoupleRecap(
  data: AppDataState,
  getReviewBucket: (slug?: string) => ReviewBucket,
  year = new Date().getFullYear()
): CoupleRecapStats {
  const completedEventsCount = data.events.filter(
    (e) => e.status === 'done' && matchesLocalYear(e.date?.trim() || e.startsAt, year)
  ).length;

  const newPlacesCount = data.subjects.filter(
    (s) =>
      s.kind === 'place' &&
      s.tryStatus !== 'want_to_try' &&
      matchesLocalYear(s.date?.trim() || s.createdAt, year)
  ).length;

  const moviesWatchedCount = data.subjects.filter(
    (s) =>
      isMovieSubject(s, getReviewBucket) &&
      s.tryStatus !== 'want_to_try' &&
      matchesLocalYear(s.date?.trim() || s.createdAt, year)
  ).length;

  const wantToTryCount = data.subjects.filter((s) => s.tryStatus === 'want_to_try').length;

  // Group rated reviews from `year` using the same groups as the review cards to compare Kari vs Emi
  const bySubject = new Map<
    string,
    { subjectName: string; subjectId?: string; kari?: number; emi?: number }
  >();

  const sortedReviews = [...data.reviews]
    .filter((rev) => matchesLocalYear(rev.date, year))
    .sort((a, b) => compareIsoDesc(a.date, b.date));

  for (const rev of sortedReviews) {
    if (rev.rating === undefined) continue;
    const key = reviewGroupKey(rev);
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
