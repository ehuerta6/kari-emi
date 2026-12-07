import React from 'react';
import { Bookmark, Check, Dices, Film, Plus, RotateCcw, Star } from 'lucide-react';
import type {
  MemberId,
  MemberProfile,
  ReviewRecord,
  SubjectRecord,
  TagRecord,
  TryStatus,
} from '../types/domain';
import { formatCalendarDate } from '../utils/dates';
import { getLatestReviewByAuthor } from '../utils/subjects';
import { formatTitleWithYear } from '../lib/tmdb';
import { ContentCard } from '../components/ContentCard';
import { MoviePoster } from '../components/MoviePoster';
import type { EditorState } from '../components/EntityFormModal';

export type MovieTryFilter = 'all' | 'want_to_try' | 'tried';

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface MoviesViewProps {
  movies: SubjectRecord[];
  allMoviesCount: number;
  watchlistCount: number;
  watchedCount: number;
  tryFilter: MovieTryFilter;
  onTryFilterChange: (next: MovieTryFilter) => void;
  allReviews: ReviewRecord[];
  profiles: Record<MemberId, MemberProfile>;
  getSubjectTypeLabel: (slug: string) => string;
  resolveTags: (ids: string[]) => TagRecord[];
  selectedTagId: string | null;
  searchQuery: string;
  hasActiveFilters: boolean;
  onTagClick: (tagId: string) => void;
  onClearFilters: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onDeleteSubject: (id: string) => Promise<boolean>;
  onToggleTryStatus: (subject: SubjectRecord, nextStatus: TryStatus) => Promise<void>;
  onOpenDatePicker: () => void;
  toolbar: React.ReactNode;
}

export const MoviesView: React.FC<MoviesViewProps> = ({
  movies,
  allMoviesCount,
  watchlistCount,
  watchedCount,
  tryFilter,
  onTryFilterChange,
  allReviews,
  profiles,
  getSubjectTypeLabel,
  resolveTags,
  selectedTagId,
  searchQuery,
  hasActiveFilters,
  onTagClick,
  onClearFilters,
  onOpenSubject,
  onOpenEditor,
  onRequestDelete,
  onDeleteSubject,
  onToggleTryStatus,
  onOpenDatePicker,
  toolbar,
}) => {
  return (
    <div key="movies" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Movies</h1>
          <span className="section-count">{movies.length}</span>
        </div>

        <div className="quick-create-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenDatePicker}
          >
            <Dices size={13} />
            Pick a movie
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true })}
          >
            <Plus size={14} />
            Add movie
          </button>
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-1.5 mb-2.5"
        role="group"
        aria-label="Filter movies by watch status"
      >
        <button
          type="button"
          className={`tag-chip ${tryFilter === 'all' ? 'active' : ''}`}
          aria-pressed={tryFilter === 'all'}
          onClick={() => onTryFilterChange('all')}
        >
          All ({allMoviesCount})
        </button>
        <button
          type="button"
          className={`tag-chip ${tryFilter === 'want_to_try' ? 'active' : ''}`}
          aria-pressed={tryFilter === 'want_to_try'}
          onClick={() => onTryFilterChange('want_to_try')}
        >
          Watchlist ({watchlistCount})
        </button>
        <button
          type="button"
          className={`tag-chip ${tryFilter === 'tried' ? 'active' : ''}`}
          aria-pressed={tryFilter === 'tried'}
          onClick={() => onTryFilterChange('tried')}
        >
          Watched ({watchedCount})
        </button>
      </div>

      {toolbar}

      {movies.length === 0 ? (
        <div className="empty-state" aria-live="polite">
          <h3>{hasActiveFilters ? 'No matching movies' : 'No movies or shows yet'}</h3>
          <p>
            {searchQuery.trim()
              ? `No movies or shows matched “${searchQuery.trim()}”.`
              : tryFilter === 'want_to_try'
                ? 'Your watchlist is empty. Search a title on TMDB and save it to Watchlist!'
                : 'Track movies and shows you watched together or want to watch next.'}
          </p>
          <div className="empty-state-actions">
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClearFilters}
              >
                <RotateCcw size={12} />
                Clear filters
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onOpenEditor({
                  kind: 'subject',
                  defaultKind: 'movie',
                  lockKind: true,
                  defaultName: searchQuery.trim() || undefined,
                })
              }
            >
              <Film size={12} />
              {searchQuery.trim() ? `Add “${searchQuery.trim()}”` : 'Add movie'}
            </button>
          </div>
        </div>
      ) : (
        <div className="card-grid">
          {movies.map((movie) => {
            const movieReviews = allReviews.filter((r) => r.subjectId === movie.id);
            const kariReview = getLatestReviewByAuthor(movieReviews, 'kari');
            const emiReview = getLatestReviewByAuthor(movieReviews, 'emi');
            const isWatchlist = movie.tryStatus === 'want_to_try';
            const typeLabel =
              movie.tmdbMediaType === 'tv'
                ? 'TV Show'
                : movie.tmdbMediaType === 'movie'
                  ? 'Movie'
                  : getSubjectTypeLabel(movie.kind);

            const ratingParts: string[] = [];
            if (kariReview?.rating !== undefined) {
              ratingParts.push(`${profiles.kari.name} ${kariReview.rating}★`);
            }
            if (emiReview?.rating !== undefined) {
              ratingParts.push(`${profiles.emi.name} ${emiReview.rating}★`);
            }

            return (
              <ContentCard
                key={movie.id}
                typeLabel={typeLabel}
                dateLabel={movie.date ? formatCalendarDate(movie.date) : undefined}
                title={formatTitleWithYear(movie.name, movie.releaseYear)}
                onTitleClick={() => onOpenSubject(movie.id)}
                tags={resolveTags(movie.tagIds)}
                activeTagId={selectedTagId}
                onTagClick={onTagClick}
                createdBy={movie.createdBy}
                updatedBy={movie.updatedBy}
                onEdit={() => onOpenEditor({ kind: 'subject', existing: movie })}
                onDelete={() =>
                  onRequestDelete({
                    title: movie.name,
                    typeLabel,
                    detailMessage:
                      'Existing reviews will keep this title as visible text, and only the reusable link will be removed.',
                    onConfirm: () => onDeleteSubject(movie.id),
                  })
                }
              >
                <div className="flex items-start gap-3">
                  <MoviePoster posterPath={movie.posterPath} title={movie.name} size="sm" />
                  <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                    {isWatchlist && (
                      <div>
                        <span className="want-to-try-badge">
                          <Bookmark size={11} />
                          Want to watch
                        </span>
                      </div>
                    )}

                    {ratingParts.length > 0 && (
                      <div className="compact-row-meta-line font-medium text-ink">
                        {ratingParts.join(' · ')}
                      </div>
                    )}

                    {movie.notes && <p className="m-0">{movie.notes}</p>}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onOpenEditor({
                            kind: 'review',
                            defaultSubjectId: movie.id,
                            defaultSubjectName: movie.name,
                          })
                        }
                      >
                        <Star size={12} />
                        {movieReviews.length > 0 ? 'Add review' : 'Review'}
                      </button>
                      {isWatchlist && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void onToggleTryStatus(movie, 'tried')}
                        >
                          <Check size={12} />
                          Mark watched
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </ContentCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
