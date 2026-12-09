import React from 'react';
import { Loader2, Search, Unlink, X } from 'lucide-react';
import type { TmdbSearchMatch } from '../../lib/tmdb';
import type { TmdbMediaType } from '../../types/domain';
import { MoviePoster } from '../MoviePoster';

interface TmdbTitleSearchInputProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  name: string;
  tmdbLoading: boolean;
  isTmdbComboboxActive: boolean;
  isListboxOpen: boolean;
  activeOptionId?: string;
  onNameChange: (val: string) => void;
  onFocus: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onClear: () => void;
}

export const TmdbTitleSearchInput: React.FC<TmdbTitleSearchInputProps> = ({
  inputRef,
  name,
  tmdbLoading,
  isTmdbComboboxActive,
  isListboxOpen,
  activeOptionId,
  onNameChange,
  onFocus,
  onKeyDown,
  onClear,
}) => (
  <div className="relative">
    <div className="search-input-wrap w-full max-w-none">
      {tmdbLoading ? (
        <Loader2 size={14} className="animate-spin text-ink-muted" aria-hidden="true" />
      ) : (
        <Search size={14} aria-hidden="true" />
      )}
      <input
        id="sub-name"
        ref={inputRef}
        className="input !pl-8 !pr-8"
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        role={isTmdbComboboxActive ? 'combobox' : undefined}
        aria-expanded={isTmdbComboboxActive ? isListboxOpen : undefined}
        aria-controls={isListboxOpen ? 'tmdb-results-listbox' : undefined}
        aria-autocomplete={isTmdbComboboxActive ? 'list' : undefined}
        aria-activedescendant={isTmdbComboboxActive ? activeOptionId : undefined}
        placeholder="Type a title (e.g. Past Lives, Spirited Away)..."
        required
        autoComplete="off"
        data-autofocus
      />
      {name && (
        <button
          type="button"
          className="icon-btn !w-6 !h-6"
          style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)' }}
          aria-label="Clear title"
          onClick={onClear}
        >
          <X size={12} />
        </button>
      )}
    </div>
  </div>
);

interface TmdbResultsPanelProps {
  name: string;
  releaseYear: string;
  posterPath?: string;
  tmdbId?: number;
  tmdbMediaType?: TmdbMediaType;
  tmdbLiveStatus: string;
  isListboxOpen: boolean;
  tmdbResults: TmdbSearchMatch[];
  activeTmdbIndex: number;
  showOfflineNotice: boolean;
  onActiveIndexChange: (index: number) => void;
  onSelectMatch: (match: TmdbSearchMatch) => void;
  onUnlink: () => void;
}

export const TmdbResultsPanel: React.FC<TmdbResultsPanelProps> = ({
  name,
  releaseYear,
  posterPath,
  tmdbId,
  tmdbMediaType,
  tmdbLiveStatus,
  isListboxOpen,
  tmdbResults,
  activeTmdbIndex,
  showOfflineNotice,
  onActiveIndexChange,
  onSelectMatch,
  onUnlink,
}) => (
  <div className="flex flex-col gap-2">
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {tmdbLiveStatus}
    </div>

    {tmdbId && (
      <div className="flex items-center gap-3 rounded-xl border border-blue-border/80 bg-surface-tint/50 p-2.5">
        <MoviePoster posterPath={posterPath} title={name || 'Movie'} size="xs" />
        <div className="min-w-0 flex-1">
          <div className="text-[0.88rem] font-semibold text-ink truncate">
            {name}
            {releaseYear ? ` (${releaseYear})` : ''}
          </div>
          <div className="text-[0.74rem] text-ink-muted">
            TMDB · {tmdbMediaType === 'tv' ? 'TV Show' : 'Movie'}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onUnlink}
          title="Change TMDB match"
        >
          <Unlink size={12} />
          Change
        </button>
      </div>
    )}

    {isListboxOpen && (
      <div
        id="tmdb-results-listbox"
        className="max-h-[230px] overflow-y-auto rounded-xl border border-border bg-surface divide-y divide-border/70 shadow-soft"
        role="listbox"
        aria-label="TMDB search results"
      >
        {tmdbResults.map((match, idx) => {
          const isActive = idx === activeTmdbIndex;
          return (
            <div
              key={`${match.mediaType}-${match.tmdbId}`}
              id={`tmdb-option-${match.mediaType}-${match.tmdbId}`}
              role="option"
              aria-selected={isActive}
              className={`w-full flex items-start gap-2.5 p-2 text-left transition-colors cursor-pointer ${
                isActive ? 'bg-blue-soft/60' : 'hover:bg-surface-tint'
              }`}
              onMouseEnter={() => onActiveIndexChange(idx)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectMatch(match)}
            >
              <MoviePoster posterPath={match.posterPath} title={match.title} size="xs" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[0.86rem] font-semibold text-ink leading-snug">
                    {match.title}
                  </span>
                  {match.releaseYear && (
                    <span className="text-[0.78rem] text-ink-muted">({match.releaseYear})</span>
                  )}
                  <span className="type-pill !text-[0.68rem] !py-0 !px-1.5">
                    {match.mediaType === 'tv' ? 'TV' : 'Movie'}
                  </span>
                </div>
                {match.overview && (
                  <p className="text-[0.74rem] text-ink-muted line-clamp-2 mt-0.5 leading-snug m-0">
                    {match.overview}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    )}

    {showOfflineNotice && (
      <p className="m-0 text-[0.76rem] text-ink-muted">
        TMDB is offline right now — you can still save the title manually.
      </p>
    )}
  </div>
);
