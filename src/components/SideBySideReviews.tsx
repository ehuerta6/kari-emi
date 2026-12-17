import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GitMerge,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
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
  getMemberAverageRating,
  getSubjectPlaceContext,
  groupSideBySideReviews,
  pairGroupVisitRows,
  type ReviewVisitRow,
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
const DEFAULT_VISIBLE_VISITS = 2;

interface SideBySideReviewsProps {
  reviews: ReviewRecord[];
  compareFilter: ReviewCompareFilter;
  sortMode?: ReviewSortMode;
  catchUpMode?: boolean;
  blindMode?: boolean;
  onExitCatchUp?: () => void;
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
  const kariRating = getMemberAverageRating(kariReviews);
  const emiRating = getMemberAverageRating(emiReviews);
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
  catchUpMode = false,
  blindMode = false,
  onExitCatchUp,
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
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [peekedRows, setPeekedRows] = useState<Record<string, boolean>>({});
  const [hoveredStar, setHoveredStar] = useState<{ key: string; value: number } | null>(null);
  const [quickRateTarget, setQuickRateTarget] = useState<{
    groupKey: string;
    rowKey: string;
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
      const aK = getMemberAverageRating(a.kariReviews) ?? getMemberLatestRating(a.kariReviews);
      const aE = getMemberAverageRating(a.emiReviews) ?? getMemberLatestRating(a.emiReviews);
      const bK = getMemberAverageRating(b.kariReviews) ?? getMemberLatestRating(b.kariReviews);
      const bE = getMemberAverageRating(b.emiReviews) ?? getMemberLatestRating(b.emiReviews);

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

  const visibleGroups = useMemo(
    () => (maxGroups ? groups.slice(0, maxGroups) : groups),
    [groups, maxGroups]
  );

  const groupVisitRowsMap = useMemo(() => {
    const map = new Map<string, ReviewVisitRow[]>();
    for (const g of visibleGroups) {
      map.set(g.key, pairGroupVisitRows(g, eventMap));
    }
    return map;
  }, [visibleGroups, eventMap]);

  // In Catch-Up mode, automatically open the first pending quick-rate slot for the signed-in member
  useEffect(() => {
    if (!catchUpMode || !currentUserId) return;
    if (quickRateTarget) return;
    for (const group of visibleGroups) {
      if (!group.subjectId && !group.eventId) continue;
      const rows = groupVisitRowsMap.get(group.key) ?? [];
      for (const row of rows) {
        const mine = currentUserId === 'kari' ? row.kariReviews : row.emiReviews;
        if (mine.length === 0) {
          setQuickRateTarget({ groupKey: group.key, rowKey: row.key, memberId: currentUserId });
          setQuickRating(undefined);
          setQuickNote('');
          return;
        }
      }
    }
    onExitCatchUp?.();
  }, [catchUpMode, currentUserId, visibleGroups, groupVisitRowsMap, quickRateTarget, onExitCatchUp]);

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

  const openQuickRate = (
    groupKey: string,
    rowKey: string,
    memberId: MemberId,
    initialRating?: number
  ) => {
    setQuickRateTarget({ groupKey, rowKey, memberId });
    setQuickRating(initialRating);
    setQuickNote('');
  };

  const submitQuickRate = async (
    group: SideBySideReviewGroup,
    row: ReviewVisitRow,
    memberId: MemberId
  ) => {
    const cleanNote = quickNote.trim();
    if (quickSaving || (quickRating === undefined && !cleanNote)) return;
    setQuickSaving(true);
    try {
      const saved = await createReview({
        authorId: memberId,
        subjectId: group.subjectId,
        subjectName: group.subjectName,
        eventId: row.eventId ?? group.eventId,
        rating: quickRating,
        text: cleanNote || undefined,
        date: row.date || getTodayLocalDate(),
        tagIds: [],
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

  const renderMemberCell = (
    group: SideBySideReviewGroup,
    row: ReviewVisitRow,
    memberId: MemberId,
    memberReviews: ReviewRecord[],
    isMultiVisit: boolean
  ) => {
    const memberName = profiles[memberId].name;
    const effectiveEventId = row.eventId ?? group.eventId;

    if (memberReviews.length === 0) {
      const isQuickRating =
        quickRateTarget?.groupKey === group.key &&
        quickRateTarget?.rowKey === row.key &&
        quickRateTarget?.memberId === memberId;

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
                onClick={() => {
                  setQuickRateTarget(null);
                  if (catchUpMode) onExitCatchUp?.();
                }}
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
                void submitQuickRate(group, row, memberId);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setQuickRateTarget(null);
                  if (catchUpMode) onExitCatchUp?.();
                }
              }}
            >
              <div
                className="sbs-quick-stars"
                role="group"
                aria-label={`Quick rating for ${group.subjectName}`}
              >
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
                placeholder={
                  row.eventTitle
                    ? `${memberName}'s take on ${row.eventTitle} (optional)...`
                    : `${memberName}'s quick take (optional)...`
                }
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
                      defaultEventId: effectiveEventId,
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
                  {quickSaving ? 'Saving…' : catchUpMode ? 'Save & next' : 'Save'}
                </button>
              </div>
            </form>
          ) : !group.subjectId && !effectiveEventId ? (
            <span className="field-hint">Standalone note</span>
          ) : (
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <div
                className="sbs-inline-star-strip"
                role="group"
                aria-label={`Tap a star to rate ${group.subjectName} as ${memberName}`}
                onMouseLeave={() => setHoveredStar(null)}
              >
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const cellKey = `${group.key}:${row.key}:${memberId}`;
                  const filled = hoveredStar?.key === cellKey && hoveredStar.value >= starVal;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      className={`sbs-inline-star-btn ${filled ? 'is-hovered' : ''}`}
                      aria-label={`Rate ${starVal} ${starVal === 1 ? 'star' : 'stars'}`}
                      title={`Quick rate ${starVal}★`}
                      onMouseEnter={() => setHoveredStar({ key: cellKey, value: starVal })}
                      onClick={() => openQuickRate(group.key, row.key, memberId, starVal)}
                    >
                      <Star size={16} fill={filled ? 'currentColor' : 'none'} />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm text-[0.74rem] text-ink-muted !px-1.5"
                onClick={() =>
                  onOpenEditor({
                    kind: 'review',
                    defaultAuthorId: memberId,
                    defaultSubjectId: group.subjectId,
                    defaultSubjectName: group.subjectName,
                    defaultEventId: effectiveEventId,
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

    const rowRevealKey = `${group.key}:${row.key}`;
    const myRowReviews = currentUserId === 'kari' ? row.kariReviews : row.emiReviews;
    const isBlindVeiled = Boolean(
      blindMode &&
        currentUserId &&
        memberId !== currentUserId &&
        myRowReviews.length === 0 &&
        !peekedRows[rowRevealKey]
    );

    if (isBlindVeiled) {
      return (
        <div className={`sbs-col sbs-col-${memberId}`}>
          <div className="sbs-col-header">
            <div className="sbs-col-header-left">
              <MemberAvatar profile={profiles[memberId]} size="sm" />
              <span className="sbs-member-name">{memberName}</span>
            </div>
          </div>
          <div className="sbs-blind-veil">
            <div className="flex items-center gap-1.5 text-[0.78rem] font-medium text-ink-secondary">
              <EyeOff size={13} className="text-blue shrink-0" aria-hidden="true" />
              <span>Hidden until you rate</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm !px-2 text-[0.74rem]"
              onClick={() => setPeekedRows((prev) => ({ ...prev, [rowRevealKey]: true }))}
            >
              <Eye size={12} />
              Peek
            </button>
          </div>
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
                  {!isMultiVisit && (
                    <span className="sbs-col-date">{formatCalendarDate(rev.date)}</span>
                  )}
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
                {!isMultiVisit && linkedEvent && (
                  <div className="sbs-meta-line">
                    {onOpenEvent &&
                    linkedEvent.status === 'done' &&
                    getEventCalendarDate(linkedEvent) ? (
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
        const groupTags = resolveTags(group.tagIds).slice(0, 3);
        const signal = getComparisonSignal(group.kariReviews, group.emiReviews);
        const isMovie = Boolean(
          linkedSub && isMovieSubject(linkedSub, getSubjectReviewBucket)
        );
        const displayTitle = formatTitleWithYear(group.subjectName, linkedSub?.releaseYear);
        const visitRows = groupVisitRowsMap.get(group.key) ?? [];
        const isMultiVisit = visitRows.length > 1;
        const isExpanded = Boolean(expandedGroups[group.key]);
        const visibleRows =
          isMultiVisit && !isExpanded ? visitRows.slice(0, DEFAULT_VISIBLE_VISITS) : visitRows;
        const hiddenCount = visitRows.length - visibleRows.length;

        const kariAvg = getMemberAverageRating(group.kariReviews);
        const emiAvg = getMemberAverageRating(group.emiReviews);
        const primaryMergeCandidate = !linkedSub ? group.ambiguousCandidates[0] : undefined;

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
                    {isMultiVisit && (
                      <span className="section-count">
                        {visitRows.length} {isMovie ? 'logs' : 'visits'}
                      </span>
                    )}
                  </div>
                  <div className="sbs-meta-line">
                    {linkedSub && <span>{getSubjectTypeLabel(linkedSub.kind)}</span>}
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
                    {isMultiVisit && (kariAvg !== undefined || emiAvg !== undefined) && (
                      <>
                        {linkedSub && <span aria-hidden="true">·</span>}
                        <span className="sbs-summary-pills">
                          {kariAvg !== undefined && (
                            <span className="movie-rating-pill member-rating-pill-kari !py-0 !px-1.5 text-[0.71rem]">
                              {profiles.kari.name} {kariAvg.toFixed(1)}★
                            </span>
                          )}
                          {emiAvg !== undefined && (
                            <span className="movie-rating-pill member-rating-pill-emi !py-0 !px-1.5 text-[0.71rem]">
                              {profiles.emi.name} {emiAvg.toFixed(1)}★
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </div>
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
                {primaryMergeCandidate && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={linkingKey === group.key}
                    title={`Merge into saved ${getSubjectTypeLabel(primaryMergeCandidate.kind).toLowerCase()}`}
                    onClick={() => void handleLinkGroupToSubject(group, primaryMergeCandidate)}
                  >
                    <GitMerge size={12} />
                    Merge into {getSubjectTypeLabel(primaryMergeCandidate.kind)}
                    {getSubjectPlaceContext(primaryMergeCandidate, subjectMap)
                      ? ` · ${getSubjectPlaceContext(primaryMergeCandidate, subjectMap)}`
                      : ''}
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

            <div className="sbs-visit-rows">
              {visibleRows.map((row) => {
                const rowEvent = row.eventId ? eventMap.get(row.eventId) : undefined;
                const canOpenRowEvent = Boolean(
                  onOpenEvent &&
                    rowEvent &&
                    rowEvent.status === 'done' &&
                    getEventCalendarDate(rowEvent)
                );

                return (
                  <div key={row.key} className={`sbs-visit-row ${isMultiVisit ? 'is-multi' : ''}`}>
                    {isMultiVisit && (
                      <div className="sbs-visit-strip">
                        <CalendarDays size={12} className="shrink-0 text-ink-muted" aria-hidden="true" />
                        <span className="font-medium text-ink-secondary">
                          {formatCalendarDate(row.date)}
                        </span>
                        {row.eventTitle && (
                          <>
                            <span aria-hidden="true" className="text-ink-muted">·</span>
                            {canOpenRowEvent && rowEvent ? (
                              <button
                                type="button"
                                className="inline-place-link"
                                onClick={() => onOpenEvent?.(rowEvent.id)}
                              >
                                {row.eventTitle}
                              </button>
                            ) : (
                              <span className="text-ink-muted truncate">{row.eventTitle}</span>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    <div className="sbs-columns">
                      {renderMemberCell(group, row, 'kari', row.kariReviews, isMultiVisit)}
                      {renderMemberCell(group, row, 'emi', row.emiReviews, isMultiVisit)}
                    </div>
                  </div>
                );
              })}
            </div>

            {isMultiVisit && visitRows.length > DEFAULT_VISIBLE_VISITS && (
              <div className="pt-1 border-t border-surface-tint flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm sbs-expand-visits-btn"
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                  }
                >
                  {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  {isExpanded
                    ? 'Show fewer visits'
                    : `Show ${hiddenCount} earlier ${hiddenCount === 1 ? (isMovie ? 'log' : 'visit') : isMovie ? 'logs' : 'visits'}`}
                </button>
                {linkedSub && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm text-[0.75rem]"
                    onClick={() =>
                      onOpenEditor({
                        kind: 'review',
                        defaultSubjectId: linkedSub.id,
                        defaultSubjectName: linkedSub.name,
                      })
                    }
                  >
                    <Plus size={12} />
                    Log another {isMovie ? 'watch' : 'visit'}
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
