import React, { useMemo, useState } from 'react';
import { Bookmark, Check, Eye, EyeOff, Plus, Sparkles, Star, X } from 'lucide-react';
import type {
  EventRecord,
  MemberId,
  MemberProfile,
  ReviewRecord,
  SubjectRecord,
  TagRecord,
} from '../types/domain';
import { computeReviewCompareCounts } from '../utils/catalogSort';
import { formatCalendarDate } from '../utils/dates';
import { formatTitleWithYear } from '../lib/tmdb';
import { isMovieSubject } from '../utils/subjects';
import { ContentCard } from '../components/ContentCard';
import { MoviePoster } from '../components/MoviePoster';
import {
  SideBySideReviews,
  type ReviewCompareFilter,
  type ReviewSortMode,
} from '../components/SideBySideReviews';
import type { EditorState } from '../components/EntityFormModal';

export type ReviewCategoryFilter = 'all' | 'food' | 'movies' | 'places' | 'other';

const REVIEW_CATEGORY_LABELS: Record<ReviewCategoryFilter, string> = {
  all: 'All',
  food: 'Food & Drinks',
  movies: 'Movies & Shows',
  places: 'Places',
  other: 'Other',
};

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface ReviewsViewProps {
  currentUserId: MemberId | null;
  filteredReviews: ReviewRecord[];
  categoryCounts: Record<ReviewCategoryFilter, number>;
  unreviewedCatalogItems: SubjectRecord[];
  reviewCategoryFilter: ReviewCategoryFilter;
  onReviewCategoryFilterChange: (cat: ReviewCategoryFilter) => void;
  reviewCompareFilter: ReviewCompareFilter;
  onReviewCompareFilterChange: (filter: ReviewCompareFilter) => void;
  reviewSortMode: ReviewSortMode;
  onReviewSortModeChange: (sort: ReviewSortMode) => void;
  subjectMap: Map<string, SubjectRecord>;
  eventMap: Map<string, EventRecord>;
  profiles: Record<MemberId, MemberProfile>;
  getSubjectTypeLabel: (kind: string) => string;
  getSubjectReviewBucket: (kind?: string) => 'food' | 'movies' | 'places' | 'other';
  resolveTags: (ids: string[]) => TagRecord[];
  selectedTagId: string | null;
  hasActiveFilters: boolean;
  onTagClick: (tagId: string) => void;
  onClearFilters: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onDeleteReview: (id: string) => Promise<boolean>;
  onDeleteSubject: (id: string) => Promise<boolean>;
  toolbar: React.ReactNode;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  currentUserId,
  filteredReviews,
  categoryCounts,
  unreviewedCatalogItems,
  reviewCategoryFilter,
  onReviewCategoryFilterChange,
  reviewCompareFilter,
  onReviewCompareFilterChange,
  reviewSortMode,
  onReviewSortModeChange,
  subjectMap,
  eventMap,
  profiles,
  getSubjectTypeLabel,
  getSubjectReviewBucket,
  resolveTags,
  selectedTagId,
  hasActiveFilters,
  onTagClick,
  onClearFilters,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onRequestDelete,
  onDeleteReview,
  onDeleteSubject,
  toolbar,
}) => {
  const [onlyWantToTry, setOnlyWantToTry] = useState(false);
  const [catchUpMode, setCatchUpMode] = useState(false);
  const [blindMode, setBlindMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('kari_emi_blind_rating') === '1';
    } catch {
      return false;
    }
  });

  const toggleBlindMode = () => {
    setBlindMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('kari_emi_blind_rating', next ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  };

  const compareCounts = useMemo(
    () => computeReviewCompareCounts(filteredReviews, currentUserId),
    [filteredReviews, currentUserId]
  );

  const effectiveCatchUp = catchUpMode && compareCounts.missing_mine > 0;

  const wantToTryItemsCount = unreviewedCatalogItems.filter(
    (item) => item.tryStatus === 'want_to_try'
  ).length;
  const effectiveOnlyWantToTry = onlyWantToTry && wantToTryItemsCount > 0;
  const visibleCatalogItems = effectiveOnlyWantToTry
    ? unreviewedCatalogItems.filter((item) => item.tryStatus === 'want_to_try')
    : unreviewedCatalogItems;

  return (
    <div key="reviews" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Reviews</h1>
          <span className="section-count">{filteredReviews.length}</span>
        </div>

        <div className="quick-create-bar">
          <button
            type="button"
            className={`btn btn-sm ${blindMode ? 'btn-filter-active' : 'btn-secondary'}`}
            aria-pressed={blindMode}
            title="Hide your partner's rating until you submit yours"
            onClick={toggleBlindMode}
          >
            {blindMode ? <EyeOff size={13} /> : <Eye size={13} />}
            Blind mode
          </button>
          {compareCounts.missing_mine > 0 && (
            <button
              type="button"
              className={`btn btn-sm ${effectiveCatchUp ? 'btn-warm' : 'btn-secondary'}`}
              onClick={() => {
                if (effectiveCatchUp) {
                  setCatchUpMode(false);
                } else {
                  onReviewCompareFilterChange('missing_mine');
                  setCatchUpMode(true);
                }
              }}
            >
              {effectiveCatchUp ? <X size={13} /> : <Sparkles size={13} />}
              {effectiveCatchUp
                ? 'Exit catch-up'
                : `Catch up (${compareCounts.missing_mine})`}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'review' })}
          >
            <Plus size={14} />
            Write review
          </button>
        </div>
      </div>

      {toolbar}

      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter reviews by category">
          {(Object.keys(REVIEW_CATEGORY_LABELS) as ReviewCategoryFilter[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`tag-chip ${reviewCategoryFilter === cat ? 'active' : ''}`}
              aria-pressed={reviewCategoryFilter === cat}
              onClick={() => onReviewCategoryFilterChange(cat)}
            >
              {REVIEW_CATEGORY_LABELS[cat]} ({categoryCounts[cat]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="select compact-select"
            aria-label="Filter reviews by comparison"
            value={reviewCompareFilter}
            onChange={(e) => {
              const next = e.target.value as ReviewCompareFilter;
              onReviewCompareFilterChange(next);
              if (next !== 'missing_mine') setCatchUpMode(false);
            }}
          >
            <option value="all">Everyone ({compareCounts.all})</option>
            <option value="both">Both reviewed ({compareCounts.both})</option>
            <option value="missing_mine">Missing mine ({compareCounts.missing_mine})</option>
            <option value="waiting">Waiting ({compareCounts.waiting})</option>
          </select>
          <select
            className="select compact-select"
            aria-label="Sort reviews"
            value={reviewSortMode}
            onChange={(e) => onReviewSortModeChange(e.target.value as ReviewSortMode)}
          >
            <option value="recent">Most recent</option>
            <option value="highest_rated">Highest rated</option>
            <option value="biggest_split">Biggest split</option>
          </select>
        </div>
      </div>

      <SideBySideReviews
        reviews={filteredReviews}
        compareFilter={reviewCompareFilter}
        sortMode={reviewSortMode}
        catchUpMode={effectiveCatchUp}
        blindMode={blindMode}
        onExitCatchUp={() => setCatchUpMode(false)}
        subjectMap={subjectMap}
        eventMap={eventMap}
        resolveTags={resolveTags}
        activeTagId={selectedTagId}
        onTagClick={onTagClick}
        onOpenSubject={onOpenSubject}
        onOpenEvent={onOpenEvent}
        onOpenEditor={onOpenEditor}
        onDeleteReview={(rev) =>
          onRequestDelete({
            title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
            typeLabel: 'Review',
            onConfirm: () => onDeleteReview(rev.id),
          })
        }
        hasActiveFilters={hasActiveFilters}
        onClearFilters={onClearFilters}
      />

      {/* Saved non-place items (e.g. dishes/other) without reviews yet */}
      {unreviewedCatalogItems.length > 0 && (
        <section className="mt-7">
          <div className="section-header section-header-wrap">
            <h2 className="section-title">
              Saved to review
              <span className="section-count">{visibleCatalogItems.length}</span>
            </h2>
            {wantToTryItemsCount > 0 && (
              <button
                type="button"
                className={`tag-chip ${onlyWantToTry ? 'active' : ''}`}
                aria-pressed={onlyWantToTry}
                onClick={() => setOnlyWantToTry((prev) => !prev)}
              >
                <Bookmark size={11} />
                Want to try ({wantToTryItemsCount})
              </button>
            )}
          </div>

          <div className="card-grid">
            {visibleCatalogItems.map((item) => {
              const isMovie = isMovieSubject(item, getSubjectReviewBucket);
              const isWantToTry = item.tryStatus === 'want_to_try';
              return (
                <ContentCard
                  key={item.id}
                  typeLabel={getSubjectTypeLabel(item.kind)}
                  dateLabel={item.date ? formatCalendarDate(item.date) : undefined}
                  title={formatTitleWithYear(item.name, item.releaseYear)}
                  onTitleClick={() => onOpenSubject(item.id)}
                  tags={resolveTags(item.tagIds)}
                  activeTagId={selectedTagId}
                  onTagClick={onTagClick}
                  createdBy={item.createdBy}
                  updatedBy={item.updatedBy}
                  onEdit={() => onOpenEditor({ kind: 'subject', existing: item })}
                  onDelete={() =>
                    onRequestDelete({
                      title: item.name,
                      typeLabel: getSubjectTypeLabel(item.kind),
                      onConfirm: () => onDeleteSubject(item.id),
                    })
                  }
                >
                  <div className={isMovie ? 'flex items-start gap-3' : undefined}>
                    {isMovie && (
                      <MoviePoster posterPath={item.posterPath} title={item.name} size="sm" />
                    )}
                    <div className="min-w-0 flex-1">
                      {isWantToTry && (
                        <div className="mb-1.5">
                          <span className="want-to-try-badge">
                            <Bookmark size={11} />
                            {isMovie ? 'Want to watch' : 'Want to try'}
                          </span>
                        </div>
                      )}
                      {item.notes && <p>{item.notes}</p>}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            onOpenEditor({
                              kind: 'review',
                              defaultSubjectId: item.id,
                              defaultSubjectName: item.name,
                            })
                          }
                        >
                          <Star size={12} />
                          Add review
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            onOpenEditor({
                              kind: 'outing',
                              defaultSubjectId: item.id,
                            })
                          }
                        >
                          <Check size={12} />
                          Log memory
                        </button>
                      </div>
                    </div>
                  </div>
                </ContentCard>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
