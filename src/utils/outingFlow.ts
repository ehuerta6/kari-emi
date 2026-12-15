import type { EventRecord, MemberId, ReviewRecord, SubjectRecord } from '../types/domain';
import type { TimelineItemFilter } from '../components/VisualTimeline';

export interface EventReviewContext {
  defaultSubjectId?: string;
  defaultSubjectName?: string;
  defaultAuthorId: MemberId;
  missingAuthorId: MemberId | null;
}

/**
 * Infers the best prefilled subject and author when adding a review directly
 * from an existing completed outing/event card.
 */
export function inferEventReviewContext(
  event: EventRecord,
  eventReviews: ReviewRecord[],
  subjectMap: Map<string, SubjectRecord>,
  currentUserId: MemberId | null
): EventReviewContext {
  const featuredSubject = event.subjectId ? subjectMap.get(event.subjectId) : undefined;
  const firstReview = eventReviews[0];
  const fallbackPlace = event.placeId ? subjectMap.get(event.placeId) : undefined;
  const defaultSubjectId = featuredSubject?.id ??
    (firstReview ? firstReview.subjectId : event.subjectName ? undefined : fallbackPlace?.id);
  const defaultSubjectName = featuredSubject?.name ?? firstReview?.subjectName ??
    event.subjectName ?? fallbackPlace?.name ?? event.title;
  const matchingReviews = eventReviews.filter((review) =>
    review.subjectId && defaultSubjectId
      ? review.subjectId === defaultSubjectId
      : review.subjectName.trim().toLowerCase() === defaultSubjectName.trim().toLowerCase()
  );

  const hasKari = matchingReviews.some((r) => r.authorId === 'kari');
  const hasEmi = matchingReviews.some((r) => r.authorId === 'emi');

  let missingAuthorId: MemberId | null = null;
  if (hasKari && !hasEmi) missingAuthorId = 'emi';
  else if (hasEmi && !hasKari) missingAuthorId = 'kari';

  const defaultAuthorId: MemberId = missingAuthorId ?? currentUserId ?? 'kari';

  return {
    defaultSubjectId,
    defaultSubjectName,
    defaultAuthorId,
    missingAuthorId,
  };
}

/**
 * Selects which reviews appear as standalone timeline cards for a given filter:
 * - `all`: only standalone reviews not already grouped inside a completed event or dated subject
 * - `reviews`: EVERY dated review (including those linked to completed events) in descending date order
 * - other filters: none
 */
export function getTimelineReviewsForFilter(
  allDatedReviews: ReviewRecord[],
  standaloneReviews: ReviewRecord[],
  filter: TimelineItemFilter
): ReviewRecord[] {
  if (filter === 'reviews') {
    return [...allDatedReviews]
      .filter((r) => Boolean(r.date))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  if (filter === 'all') {
    return standaloneReviews;
  }
  return [];
}

export interface MemberReviewDraft {
  rating?: number;
  text: string;
}

export interface OutingReviewInput {
  authorId: MemberId;
  subjectName: string;
  subjectId?: string;
  eventId: string;
  rating?: number;
  text?: string;
  date: string;
  tagIds: string[];
}

export type OutingSubjectDraft = Pick<
  SubjectRecord,
  'name' | 'kind' | 'tmdbId' | 'tmdbMediaType' | 'releaseYear' | 'posterPath'
>;

export interface OutingItemInput {
  subjectId?: string;
  subject?: OutingSubjectDraft & { id: string; parentPlaceId?: string };
  reviews: Array<OutingReviewInput & { id: string }>;
}

export interface OutingSaveInput extends OutingItemInput {
  extraItems?: OutingItemInput[];
  eventId: string;
  event?: Pick<
    EventRecord,
    'title' | 'date' | 'startsAt' | 'placeId' | 'subjectId' | 'subjectName' | 'notes' | 'tagIds'
  >;
}

export function hasMemberReviewContent(draft: MemberReviewDraft): boolean {
  return draft.rating !== undefined || draft.text.trim().length > 0;
}

export function resolveOutingTitle(explicitTitle: string, subjectName: string): string {
  return explicitTitle.trim() || subjectName.trim();
}

/**
 * Builds 0, 1, or 2 separately attributed review payloads for Kari and Emi
 * linked to the same outing (`eventId`) and subject.
 */
export function buildOutingReviewInputs(params: {
  kari: MemberReviewDraft;
  emi: MemberReviewDraft;
  date: string;
  eventId: string;
  subjectId?: string;
  subjectName: string;
  tagIds: string[];
}): OutingReviewInput[] {
  const cleanSubjectName = params.subjectName.trim();
  if (!cleanSubjectName) return [];

  const outputs: OutingReviewInput[] = [];
  for (const authorId of ['kari', 'emi'] as const) {
    const draft = params[authorId];
    if (!hasMemberReviewContent(draft)) continue;
    outputs.push({
      authorId,
      subjectName: cleanSubjectName,
      subjectId: params.subjectId || undefined,
      eventId: params.eventId,
      rating: draft.rating,
      text: draft.text.trim() || undefined,
      date: params.date,
      tagIds: params.tagIds,
    });
  }
  return outputs;
}
