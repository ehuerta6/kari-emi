import React, { useState } from 'react';
import { ArrowUpRight, Link2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useStore } from '../data/store';
import type {
  EventRecord,
  MemberId,
  ReviewRecord,
  SubjectRecord,
  TagRecord,
} from '../types/domain';
import { formatCalendarDate, getEventCalendarDate } from '../utils/dates';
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

interface SideBySideReviewsProps {
  reviews: ReviewRecord[];
  compareFilter: ReviewCompareFilter;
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

function getComparisonSignal(
  kariReviews: ReviewRecord[],
  emiReviews: ReviewRecord[]
): { label: string; tone: 'warm' | 'blue' } | null {
  const kariRated = kariReviews.find((r) => typeof r.rating === 'number');
  const emiRated = emiReviews.find((r) => typeof r.rating === 'number');
  if (kariRated?.rating === undefined || emiRated?.rating === undefined) return null;

  if (kariRated.rating >= 4 && emiRated.rating >= 4) {
    return { label: 'Both loved it', tone: 'warm' };
  }
  if (Math.abs(kariRated.rating - emiRated.rating) >= 1.5) {
    return { label: 'Split take', tone: 'blue' };
  }
  return null;
}

export const SideBySideReviews: React.FC<SideBySideReviewsProps> = ({
  reviews,
  compareFilter,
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
    updateReview,
  } = useStore();
  const [linkingKey, setLinkingKey] = useState<string | null>(null);

  const allGroups = groupSideBySideReviews(reviews, data.subjects, eventMap, subjectMap);

  const groups = allGroups.filter((g) => {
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
      return (
        <div className={`sbs-col sbs-col-empty sbs-col-${memberId}`}>
          <div className="sbs-col-header">
            <div className="sbs-col-header-left">
              <MemberAvatar profile={profiles[memberId]} size="sm" />
              <span className="sbs-member-name">{memberName}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm sbs-add-take-btn"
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
            <Plus size={12} />
            Add {memberName}'s take
          </button>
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
