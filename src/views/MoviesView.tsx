import React from 'react';
import {
  Bookmark,
  CalendarPlus,
  Check,
  Dices,
  Film,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  MemberId,
  MemberProfile,
  ReviewRecord,
  SubjectRecord,
  TagRecord,
} from '../types/domain';
import { formatCalendarDate } from '../utils/dates';
import { computeSubjectRatingSummary, type MovieSortMode } from '../utils/catalogSort';
import { formatTitleWithYear } from '../lib/tmdb';
import { MoviePoster } from '../components/MoviePoster';
import { MemberAvatar } from '../components/MemberAvatar';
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
  sortMode: MovieSortMode;
  onSortModeChange: (next: MovieSortMode) => void;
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
  onMarkWatched: (movie: SubjectRecord) => Promise<void>;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onDeleteSubject: (id: string) => Promise<boolean>;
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
  sortMode,
  onSortModeChange,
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
  onMarkWatched,
  onRequestDelete,
  onDeleteSubject,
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

      {toolbar}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter movies by status"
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

        <select
          className="select compact-select"
          aria-label="Sort movies"
          value={sortMode}
          onChange={(e) => onSortModeChange(e.target.value as MovieSortMode)}
        >
          <option value="recent">Recently added</option>
          <option value="highest_rated">Highest individual rating</option>
          <option value="release_year">Release year</option>
          <option value="az">A–Z</option>
        </select>
      </div>

      {movies.length === 0 ? (
        <div className="empty-state" aria-live="polite">
          <div className="empty-state-icon" aria-hidden="true">
            <Film size={18} />
          </div>
          <h3>{hasActiveFilters ? 'No matching movies' : 'No movies or shows yet'}</h3>
          <p>
            {searchQuery.trim()
              ? `Nothing matched “${searchQuery.trim()}”.`
              : tryFilter === 'want_to_try'
                ? 'Your watchlist is empty. Search TMDB to save something for next time.'
                : 'Keep track of movies and shows you watched or want to watch.'}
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
            const summary = computeSubjectRatingSummary(movie.id, allReviews);
            const isWatchlist = movie.tryStatus === 'want_to_try';
            const typeLabel =
              movie.tmdbMediaType === 'tv'
                ? 'TV Show'
                : movie.tmdbMediaType === 'movie'
                  ? 'Movie'
                  : getSubjectTypeLabel(movie.kind);
            const tags = resolveTags(movie.tagIds);

            return (
              <article key={movie.id} className="movie-card">
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    className="border-0 bg-transparent p-0 shrink-0 rounded-[10px] overflow-hidden"
                    onClick={() => onOpenSubject(movie.id)}
                    aria-label={`Open ${movie.name}`}
                  >
                    <MoviePoster posterPath={movie.posterPath} title={movie.name} size="md" />
                  </button>

                  <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="type-pill">{typeLabel}</span>
                        {isWatchlist ? (
                          <span className="want-to-try-badge">
                            <Bookmark size={10} />
                            Watchlist
                          </span>
                        ) : (
                          movie.date && (
                            <span className="card-date">{formatCalendarDate(movie.date)}</span>
                          )
                        )}
                      </div>

                      <div className="card-actions reveal-actions">
                        <button
                          type="button"
                          className="icon-btn !w-6 !h-6"
                          onClick={() => onOpenEditor({ kind: 'subject', existing: movie })}
                          aria-label={`Edit ${movie.name}`}
                          title="Edit"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger !w-6 !h-6"
                          onClick={() =>
                            onRequestDelete({
                              title: movie.name,
                              typeLabel,
                              detailMessage: 'Existing reviews keep the title as text.',
                              onConfirm: () => onDeleteSubject(movie.id),
                            })
                          }
                          aria-label={`Delete ${movie.name}`}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <h3 className="card-title">
                      <button
                        type="button"
                        className="card-title-btn"
                        onClick={() => onOpenSubject(movie.id)}
                      >
                        {formatTitleWithYear(movie.name, movie.releaseYear)}
                      </button>
                    </h3>

                    {(summary.kariRating !== undefined || summary.emiRating !== undefined) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {summary.kariRating !== undefined && (
                          <span className="movie-rating-pill member-rating-pill-kari">
                            <MemberAvatar profile={profiles.kari} size="xs" />
                            <span className="sr-only">{profiles.kari.name} rated </span>
                            {summary.kariRating}★
                          </span>
                        )}
                        {summary.emiRating !== undefined && (
                          <span className="movie-rating-pill member-rating-pill-emi">
                            <MemberAvatar profile={profiles.emi} size="xs" />
                            <span className="sr-only">{profiles.emi.name} rated </span>
                            {summary.emiRating}★
                          </span>
                        )}
                        {summary.consensus && (
                          <span className={`sbs-consensus-pill ${summary.consensus.tone}`}>
                            {summary.consensus.label}
                          </span>
                        )}
                      </div>
                    )}

                    {movie.notes && (
                      <p className="m-0 text-[0.83rem] text-ink-secondary line-clamp-2 leading-snug">
                        {movie.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 mt-auto">
                      {isWatchlist ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void onMarkWatched(movie)}
                          >
                            <Check size={12} />
                            Mark watched
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              onOpenEditor({
                                kind: 'event',
                                defaultStatus: 'pending',
                                defaultTitle: `Watch ${movie.name}`,
                              })
                            }
                          >
                            <CalendarPlus size={12} />
                            Plan
                          </button>
                        </>
                      ) : (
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
                          {summary.reviewCount > 0 ? 'Add review' : 'Rate'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {tags.length > 0 && (
                  <div className="card-footer">
                    <div className="card-tags">
                      {tags.map((tag) => (
                        <button
                          key={tag.id}
                          type="button"
                          className={`tag-chip ${selectedTagId === tag.id ? 'active' : ''}`}
                          onClick={() => onTagClick(tag.id)}
                        >
                          #{tag.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
