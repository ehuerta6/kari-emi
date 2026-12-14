import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Link2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useStore } from '../data/store';
import type {
  EventRecord,
  MemberId,
  ReviewRecord,
  SubjectRecord,
  TagRecord,
} from '../types/domain';
import { formatCalendarDate, getEventCalendarDate, getTodayLocalDate } from '../utils/dates';
import {
  getSubjectPlaceContext,
  groupSideBySideReviews,
  type SideBySideReviewGroup,
} from '../utils/reviewLinking';
import { isMovieSubject } from '../utils/subjects';
import { formatTitleWithYear } from '../lib/tmdb';
import { HalfStarDisplay } from './HalfStarRating';
import { MemberAvatar } from './MemberAvatar';
import { MoviePoster } from './MoviePoster';
import type { EditorState } from './EntityFormModal';

export type ReviewCompareFilter = 'all' | 'both' | 'waiting' | 'missing_mine';
export type ReviewSortMode = 'recent' | 'highest_rated' | 'biggest_split';

const QUICK_RATINGS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

interface SideBySideReviewsProps {
  reviews: ReviewRecord[];
  compareFilter: ReviewCompareFilter;
  sortMode?: ReviewSortMode;
  subjectMap: Map<string, SubjectRecord>;
  eventMap: Map<string, EventRecord>;
  resolveTags: (ids: string[]) => TagRecord[];
  activeTagId: string | null;
  onTagClick: (tagId: string) => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEvent?: (eventId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onDeleteReview: (rev: ReviewRecord) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  hideDetailsLink?: boolean;
  maxGroups?: number;
}

function getMemberLatestRating(reviews: ReviewRecord[]): number | undefined {
  const rated = reviews.find((r) => typeof r.rating === 'number');
  return rated?.rating;
}

function getComparisonSignal(
  kariReviews: ReviewRecord[],
  emiReviews: ReviewRecord[]
): { label: string; tone: 'warm' | 'blue' } | null {
  const kariRating = getMemberLatestRating(kariReviews);
  const emiRating = getMemberLatestRating(emiReviews);
  if (kariRating === undefined || emiRating === undefined) return null;

  if (kariRating >= 4 && emiRating >= 4) {
    return { label: 'Both loved it', tone: 'warm' };
  }
  if (Math.abs(kariRating - emiRating) >= 1.5) {
    return { label: 'Split take', tone: 'blue' };
  }
  return null;
}

export const SideBySideReviews: React.FC<SideBySideReviewsProps> = ({
  reviews,
  compareFilter,
  sortMode = 'recent',
  subjectMap,
  eventMap,
  resolveTags,
  activeTagId,
  onTagClick,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onDeleteReview,
  hasActiveFilters = false,
  onClearFilters,
  hideDetailsLink = false,
  maxGroups,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    createReview,
    updateReview,
  } = useStore();
  const [linkingKey, setLinkingKey] = useState<string | null>(null);
  const [quickRateTarget, setQuickRateTarget] = useState<{
    groupKey: string;
    memberId: MemberId;
  } | null>(null);
  const [quickRating, setQuickRating] = useState<number | undefined>(undefined);
  const [quickNote, setQuickNote] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  const allGroups = useMemo(
    () => groupSideBySideReviews(reviews, data.subjects, eventMap, subjectMap),
    [reviews, data.subjects, eventMap, subjectMap]
  );

  const groups = useMemo(() => {
    const filtered = allGroups.filter((g) => {
      const hasKari = g.kariReviews.length > 0;
      const hasEmi = g.emiReviews.length > 0;
      const hasBoth = hasKari && hasEmi;
      if (compareFilter === 'both') return hasBoth;
      if (compareFilter === 'waiting') return !hasBoth;
      if (compareFilter === 'missing_mine') {
        if (!currentUserId) return !hasBoth;
        return currentUserId === 'kari' ? hasEmi && !hasKari : hasKari && !hasEmi;
      }
      return true;
    });

    if (sortMode === 'recent') return filtered;

    return [...filtered].sort((a, b) => {
      const aK = getMemberLatestRating(a.kariReviews);
      const aE = getMemberLatestRating(a.emiReviews);
      const bK = getMemberLatestRating(b.kariReviews);
      const bE = getMemberLatestRating(b.emiReviews);

      if (sortMode === 'highest_rated') {
        const scoreOf = (k?: number, e?: number) => {
          if (k !== undefined && e !== undefined) return (k + e) / 2;
          return k ?? e ?? -1;
        };
        const diff = scoreOf(bK, bE) - scoreOf(aK, aE);
        if (diff !== 0) return diff;
      } else if (sortMode === 'biggest_split') {
        const splitOf = (k?: number, e?: number) =>
          k !== undefined && e !== undefined ? Math.abs(k - e) : -1;
        const diff = splitOf(bK, bE) - splitOf(aK, aE);
        if (diff !== 0) return diff;
      }
      return b.latestDate.localeCompare(a.latestDate);
    });
  }, [allGroups, compareFilter, currentUserId, sortMode]);

  const visibleGroups = maxGroups ? groups.slice(0, maxGroups) : groups;

  const handleLinkGroupToSubject = async (
    group: SideBySideReviewGroup,
    targetSubject: SubjectRecord
  ) => {
    if (linkingKey || group.unlinkedReviews.length === 0) return;
    setLinkingKey(group.key);
    try {
      await Promise.all(
        group.unlinkedReviews.map((rev) =>
          updateReview(rev.id, {
            subjectId: targetSubject.id,
            subjectName: targetSubject.name,
          })
        )
      );
    } finally {
      setLinkingKey(null);
    }
  };

  const openQuickRate = (groupKey: string, memberId: MemberId) => {
    setQuickRateTarget({ groupKey, memberId });
    setQuickRating(undefined);
    setQuickNote('');
  };

  const submitQuickRate = async (group: SideBySideReviewGroup, memberId: MemberId) => {
    const cleanNote = quickNote.trim();
    if (quickSaving || (quickRating === undefined && !cleanNote)) return;
    setQuickSaving(true);
    try {
      const saved = await createReview({
        authorId: memberId,
        subjectId: group.subjectId,
        subjectName: group.subjectName,
        eventId: group.eventId,
        rating: quickRating,
        text: cleanNote || undefined,
        date: getTodayLocalDate(),
        tagIds: group.tagIds,
      });
      if (saved) {
        setQuickRateTarget(null);
        setQuickRating(undefined);
        setQuickNote('');
      }
    } finally {
      setQuickSaving(false);
    }
  };

  if (visibleGroups.length === 0) {
    const isCelebratory =
      (compareFilter === 'missing_mine' || compareFilter === 'waiting') && !hasActiveFilters;

    const message =
      compareFilter === 'missing_mine'
        ? `You're all caught up—no pending reviews waiting on ${
            currentUserId ? profiles[currentUserId].name : 'you'
          }.`
        : compareFilter === 'both'
          ? `No items have takes from both ${profiles.kari.name} and ${profiles.emi.name} yet.`
          : compareFilter === 'waiting'
            ? 'Both of you have weighed in on everything shown here.'
            : 'No reviews match that filter.';

    return (
      <div
        className={`empty-state ${isCelebratory ? 'empty-state-celebrate' : ''}`}
        aria-live="polite"
      >
        {isCelebratory && <h3>All caught up!</h3>}
        <p>{message}</p>
        <div className="empty-state-actions">
          {hasActiveFilters && onClearFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClearFilters}>
              <RotateCcw size={12} />
              Clear filters
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'review' })}
          >
            <Plus size={12} />
            Write a review
          </button>
        </div>
      </div>
    );
  }

  const renderMemberColumn = (
    group: SideBySideReviewGroup,
    memberId: MemberId,
    memberReviews: ReviewRecord[]
  ) => {
    const memberName = profiles[memberId].name;

    if (memberReviews.length === 0) {
      const isQuickRating =
        quickRateTarget?.groupKey === group.key && quickRateTarget?.memberId === memberId;

      return (
        <div className={`sbs-col sbs-col-empty sbs-col-${memberId}`}>
          <div className="sbs-col-header w-full">
            <div className="sbs-col-header-left">
              <MemberAvatar profile={profiles[memberId]} size="sm" />
              <span className="sbs-member-name">{memberName}</span>
            </div>
            {isQuickRating && (
              <button
                type="button"
                className="icon-btn !w-6 !h-6"
                aria-label="Cancel quick rate"
                onClick={() => setQuickRateTarget(null)}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {isQuickRating ? (
            <form
              className="sbs-quick-rate"
              onSubmit={(e) => {
                e.preventDefault();
                void submitQuickRate(group, memberId);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setQuickRateTarget(null);
                }
              }}
            >
              <div className="sbs-quick-stars" role="group" aria-label={`Quick rating for ${group.subjectName}`}>
                {QUICK_RATINGS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    className={`sbs-quick-star-btn ${quickRating === step ? 'selected' : ''}`}
                    aria-pressed={quickRating === step}
                    onClick={() => setQuickRating((prev) => (prev === step ? undefined : step))}
                  >
                    {step}★
                  </button>
                ))}
              </div>
              <input
                type="text"
                className="input !py-1.5 !px-2.5 text-[0.81rem]"
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder={`${memberName}'s quick take (optional)...`}
                aria-label={`${memberName}'s quick note`}
                autoFocus
              />
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !px-1.5 text-[0.74rem]"
                  onClick={() => {
                    setQuickRateTarget(null);
                    onOpenEditor({
                      kind: 'review',
                      defaultAuthorId: memberId,
                      defaultSubjectId: group.subjectId,
                      defaultSubjectName: group.subjectName,
                      defaultEventId: group.eventId,
                    });
                  }}
                >
                  Full form
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={quickSaving || (quickRating === undefined && !quickNote.trim())}
                >
                  <Check size={12} />
                  {quickSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <button
                type="button"
                className="btn btn-ghost btn-sm sbs-add-take-btn"
                onClick={() => openQuickRate(group.key, memberId)}
              >
                <Plus size={12} />
                Quick rate
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm text-[0.75rem] text-ink-muted"
                onClick={() =>
                  onOpenEditor({
                    kind: 'review',
                    defaultAuthorId: memberId,
                    defaultSubjectId: group.subjectId,
                    defaultSubjectName: group.subjectName,
                    defaultEventId: group.eventId,
                  })
                }
              >
                Full form
              </button>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className={`sbs-col sbs-col-${memberId}`}>
        {memberReviews.map((rev, idx) => {
          const linkedEvent = rev.eventId ? eventMap.get(rev.eventId) : undefined;
          return (
            <div key={rev.id} className={idx > 0 ? 'sbs-multi-entry' : ''}>
              <div className="sbs-col-header">
                <div className="sbs-col-header-left">
                  <MemberAvatar profile={profiles[memberId]} size="sm" />
                  <span className="sbs-member-name">{memberName}</span>
                  <span className="sbs-col-date">{formatCalendarDate(rev.date)}</span>
                </div>
                <div className="card-actions reveal-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onOpenEditor({ kind: 'review', existing: rev })}
                    aria-label={`Edit ${memberName}'s review of ${rev.subjectName}`}
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onDeleteReview(rev)}
                    aria-label={`Delete ${memberName}'s review of ${rev.subjectName}`}
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div className="sbs-col-body">
                <HalfStarDisplay rating={rev.rating} />
                {rev.text && <p>{rev.text}</p>}
                {linkedEvent && (
                  <div className="sbs-meta-line">
                    {onOpenEvent && linkedEvent.status === 'done' && getEventCalendarDate(linkedEvent) ? (
                      <button
                        type="button"
                        className="inline-place-link"
                        onClick={() => onOpenEvent(linkedEvent.id)}
                      >
                        {linkedEvent.title}
                      </button>
                    ) : (
                      <span>{linkedEvent.title}</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="card-stack">
      {visibleGroups.map((group) => {
        const linkedSub = group.subjectId ? subjectMap.get(group.subjectId) : undefined;
        const parentPlace = linkedSub?.parentPlaceId
          ? subjectMap.get(linkedSub.parentPlaceId)
          : undefined;
        const groupTags = resolveTags(group.tagIds);
        const signal = getComparisonSignal(group.kariReviews, group.emiReviews);
        const isMovie = Boolean(
          linkedSub && isMovieSubject(linkedSub, getSubjectReviewBucket)
        );
        const displayTitle = formatTitleWithYear(group.subjectName, linkedSub?.releaseYear);
        const canQuickLinkUnique = Boolean(linkedSub && group.unlinkedReviews.length > 0);

        return (
          <article key={group.key} className="content-card sbs-review-card">
            <div className="sbs-card-header">
              <div className={isMovie ? 'flex items-start gap-3 min-w-0' : 'min-w-0'}>
                {isMovie && linkedSub && (
                  <MoviePoster
                    posterPath={linkedSub.posterPath}
                    title={group.subjectName}
                    size="sm"
                  />
                )}
                <div className="sbs-subject-block">
                  <div className="sbs-title-row">
                    <h3 className="card-title">
                      {linkedSub && !hideDetailsLink ? (
                        <button
                          type="button"
                          className="card-title-btn"
                          onClick={() => onOpenSubject(linkedSub.id)}
                        >
                          {displayTitle}
                        </button>
                      ) : (
                        displayTitle
                      )}
                    </h3>
                    {signal && (
                      <span className={`sbs-consensus-pill ${signal.tone}`}>{signal.label}</span>
                    )}
                  </div>
                  {linkedSub && (
                    <div className="sbs-meta-line">
                      <span>{getSubjectTypeLabel(linkedSub.kind)}</span>
                      {parentPlace && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            className="inline-place-link"
                            onClick={() => onOpenSubject(parentPlace.id)}
                          >
                            {parentPlace.name}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="sbs-header-right">
                {groupTags.length > 0 && (
                  <div className="card-tags">
                    {groupTags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        className={`tag-chip ${activeTagId === tag.id ? 'active' : ''}`}
                        onClick={() => onTagClick(tag.id)}
                      >
                        #{tag.name}
                      </button>
                    ))}
                  </div>
                )}
                {canQuickLinkUnique && linkedSub && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm text-blue"
                    disabled={linkingKey === group.key}
                    title={`Link ${group.unlinkedReviews.length === 1 ? 'review' : 'reviews'} to ${linkedSub.name} in catalog`}
                    onClick={() => void handleLinkGroupToSubject(group, linkedSub)}
                  >
                    <Link2 size={12} />
                    {linkingKey === group.key ? 'Linking…' : 'Link'}
                  </button>
                )}
                {linkedSub && !hideDetailsLink && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onOpenSubject(linkedSub.id)}
                  >
                    Details
                    <ArrowUpRight size={13} />
                  </button>
                )}
              </div>
            </div>

            {!linkedSub && group.ambiguousCandidates.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-border bg-surface-tint/60 px-2.5 py-1.5 text-[0.76rem] text-ink-secondary">
                <span>Link to:</span>
                {group.ambiguousCandidates.map((candidate) => {
                  const placeContext = getSubjectPlaceContext(candidate, subjectMap);
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      className="btn btn-secondary btn-sm !min-h-[24px] !py-0 !px-2 text-[0.74rem]"
                      disabled={linkingKey === group.key}
                      onClick={() => void handleLinkGroupToSubject(group, candidate)}
                    >
                      <Link2 size={11} />
                      {getSubjectTypeLabel(candidate.kind)}
                      {placeContext ? ` · ${placeContext}` : ''}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="sbs-columns">
              {renderMemberColumn(group, 'kari', group.kariReviews)}
              {renderMemberColumn(group, 'emi', group.emiReviews)}
            </div>
          </article>
        );
      })}
    </div>
  );
};
