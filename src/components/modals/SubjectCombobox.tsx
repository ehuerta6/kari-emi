import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Film, Loader2, Plus, X } from 'lucide-react';
import { useStore } from '../../data/store';
import {
  formatTitleWithYear,
  searchTmdbTitles,
  type TmdbSearchMatch,
} from '../../lib/tmdb';
import type { SubjectKind } from '../../types/domain';
import { sortSubjectsNewestFirst } from '../../utils/subjects';
import { MoviePoster } from '../MoviePoster';

interface SubjectComboboxProps {
  id: string;
  label: string;
  placeholder?: string;
  valueId: string;
  valueName: string;
  filterKind?: SubjectKind;
  defaultCreateKind?: SubjectKind;
  allowFreeText?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  hint?: string;
  onChange: (next: { subjectId: string; subjectName: string }) => void;
}

export const SubjectCombobox: React.FC<SubjectComboboxProps> = ({
  id,
  label,
  placeholder = 'Search or type a name...',
  valueId,
  valueName,
  filterKind,
  defaultCreateKind = 'place',
  allowFreeText = false,
  required = false,
  autoFocus = false,
  hint,
  onChange,
}) => {
  const {
    data,
    subjectTypes,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    createSubject,
  } = useStore();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [creating, setCreating] = useState(false);
  const [createKind, setCreateKind] = useState<SubjectKind>(filterKind ?? defaultCreateKind);

  // Live TMDB search when creating a Movie/Show inline
  const [tmdbMatches, setTmdbMatches] = useState<TmdbSearchMatch[]>([]);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [tmdbQueryLoaded, setTmdbQueryLoaded] = useState('');

  const effectiveCreateKind = filterKind ?? createKind;
  const isMovieCreateKind = getSubjectReviewBucket(effectiveCreateKind) === 'movies';

  const candidates = useMemo(() => {
    const basePool = filterKind
      ? data.subjects.filter((s) => s.kind === filterKind)
      : data.subjects;
    const pool = sortSubjectsNewestFirst(basePool);
    const q = valueName.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        getSubjectTypeLabel(s.kind).toLowerCase().includes(q)
    );
  }, [data.subjects, filterKind, getSubjectTypeLabel, valueName]);

  const trimmed = valueName.trim();
  const hasExactMatch = useMemo(() => {
    if (!trimmed) return false;
    return data.subjects.some(
      (s) =>
        (!filterKind || s.kind === filterKind) &&
        s.name.toLowerCase() === trimmed.toLowerCase()
    );
  }, [data.subjects, filterKind, trimmed]);

  // Close on outside click so interactive controls inside the panel work reliably
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  // Debounced TMDB lookup when typing a new movie/show inline
  useEffect(() => {
    if (!open || !isMovieCreateKind || hasExactMatch || trimmed.length < 2) {
      setTmdbLoading(false);
      return;
    }
    const controller = new AbortController();
    setTmdbLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchTmdbTitles(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setTmdbMatches(res.results.slice(0, 4));
          setTmdbQueryLoaded(trimmed);
          setTmdbLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setTmdbMatches([]);
          setTmdbQueryLoaded(trimmed);
          setTmdbLoading(false);
        }
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, isMovieCreateKind, hasExactMatch, trimmed]);

  const clampedActiveIndex =
    open && activeIndex >= 0 && activeIndex < candidates.length ? activeIndex : -1;
  const activeOptionId =
    clampedActiveIndex >= 0 ? `${id}-opt-${candidates[clampedActiveIndex].id}` : undefined;

  useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  const handleInputChange = (nextText: string) => {
    const normalized = nextText.trim().toLowerCase();
    const matches = normalized
      ? data.subjects.filter(
          (s) => (!filterKind || s.kind === filterKind) && s.name.toLowerCase() === normalized
        )
      : [];
    if (matches.length === 1) {
      onChange({ subjectId: matches[0].id, subjectName: matches[0].name });
    } else {
      onChange({ subjectId: '', subjectName: nextText });
    }
    setActiveIndex(-1);
    setOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(candidates.length > 0 ? 0 : -1);
      } else if (candidates.length > 0) {
        setActiveIndex((prev) => (prev + 1) % candidates.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(candidates.length > 0 ? candidates.length - 1 : -1);
      } else if (candidates.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? candidates.length - 1 : prev - 1));
      }
    } else if (e.key === 'Home' && open && candidates.length > 0) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && open && candidates.length > 0) {
      e.preventDefault();
      setActiveIndex(candidates.length - 1);
    } else if (e.key === 'Enter' && open && clampedActiveIndex >= 0) {
      e.preventDefault();
      const chosen = candidates[clampedActiveIndex];
      onChange({ subjectId: chosen.id, subjectName: chosen.name });
      setOpen(false);
      setActiveIndex(-1);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleCreateInline = async (tmdbMatch?: TmdbSearchMatch) => {
    if ((!trimmed && !tmdbMatch) || creating) return;
    setCreating(true);
    try {
      const created = await createSubject({
        name: tmdbMatch ? tmdbMatch.title : trimmed,
        kind: effectiveCreateKind,
        tmdbId: tmdbMatch?.tmdbId,
        tmdbMediaType: tmdbMatch?.mediaType,
        releaseYear: tmdbMatch?.releaseYear,
        posterPath: tmdbMatch?.posterPath,
        tagIds: [],
      });
      if (created) {
        onChange({ subjectId: created.id, subjectName: created.name });
        setOpen(false);
        setActiveIndex(-1);
      }
    } finally {
      setCreating(false);
    }
  };

  const visibleTmdbMatches =
    isMovieCreateKind && !hasExactMatch && tmdbQueryLoaded === trimmed ? tmdbMatches : [];
  const showListbox = Boolean(open && (candidates.length > 0 || (trimmed && !hasExactMatch)));

  return (
    <div ref={containerRef} className="field" style={{ position: 'relative' }}>
      <label htmlFor={id}>{label}</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          id={id}
          className="input select-combobox"
          style={{ paddingRight: 34 }}
          value={valueName}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          required={required}
          data-autofocus={autoFocus ? '' : undefined}
          autoComplete="off"
          role="combobox"
          aria-expanded={showListbox}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
        />
        {valueName ? (
          <button
            type="button"
            className="icon-btn"
            style={{ position: 'absolute', right: 4, width: 26, height: 26 }}
            aria-label="Clear selection"
            onClick={() => {
              onChange({ subjectId: '', subjectName: '' });
              setOpen(false);
              setActiveIndex(-1);
            }}
          >
            <X size={13} />
          </button>
        ) : (
          <ChevronDown
            size={15}
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 10,
              pointerEvents: 'none',
              color: 'var(--color-ink-muted)',
            }}
          />
        )}
      </div>

      {valueId && (
        <span className="field-hint">
          Linked to saved{' '}
          {getSubjectTypeLabel(
            data.subjects.find((s) => s.id === valueId)?.kind ?? 'other'
          ).toLowerCase()}
          .
        </span>
      )}
      {!valueId && trimmed && allowFreeText && (
        <span className="field-hint">
          Will be saved as plain text, or save it as a reusable item below.
        </span>
      )}
      {!valueId && !trimmed && hint && <span className="field-hint">{hint}</span>}

      {showListbox && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          className="absolute top-[calc(100%+4px)] left-0 right-0 z-40 bg-surface border border-border-strong rounded-[14px] shadow-float p-2 flex flex-col gap-1 max-h-[300px] overflow-y-auto"
        >
          {candidates.length > 0 && (
            <div className="flex flex-col gap-0.5">
              {candidates.map((sub, idx) => {
                const isHighlighted = idx === clampedActiveIndex;
                return (
                  <button
                    key={sub.id}
                    id={`${id}-opt-${sub.id}`}
                    type="button"
                    role="option"
                    aria-selected={valueId === sub.id}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] border-0 text-left text-[0.84rem] transition-colors ${
                      isHighlighted
                        ? 'bg-blue-soft text-ink'
                        : 'bg-transparent text-ink hover:bg-surface-tint'
                    }`}
                    style={{ fontWeight: valueId === sub.id ? 600 : 500 }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onChange({ subjectId: sub.id, subjectName: sub.name });
                      setOpen(false);
                      setActiveIndex(-1);
                    }}
                  >
                    <span className="truncate">{formatTitleWithYear(sub.name, sub.releaseYear)}</span>
                    <span className="text-[0.72rem] text-ink-muted shrink-0">
                      {[
                        getSubjectTypeLabel(sub.kind),
                        sub.kind === 'place' ? sub.locations?.[0]?.label : sub.date,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {trimmed && !hasExactMatch && (
            <div
              className={`flex flex-col gap-2 ${
                candidates.length > 0 ? 'border-t border-border pt-2 mt-1' : ''
              }`}
            >
              {!filterKind && (
                <div className="flex flex-col gap-1">
                  <span className="text-[0.72rem] font-semibold text-ink-muted px-0.5">
                    Save as reusable item:
                  </span>
                  <div
                    className="flex flex-wrap gap-1"
                    role="group"
                    aria-label="Choose item type"
                  >
                    {subjectTypes.map((t) => {
                      const active = createKind === t.slug;
                      return (
                        <button
                          key={t.slug}
                          type="button"
                          className={`tag-chip ${active ? 'active' : ''}`}
                          aria-pressed={active}
                          onClick={() => setCreateKind(t.slug)}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {isMovieCreateKind && tmdbLoading && (
                <div className="flex items-center gap-1.5 px-1 text-[0.75rem] text-ink-muted">
                  <Loader2 size={12} className="animate-spin" />
                  Searching TMDB for “{trimmed}”...
                </div>
              )}

              {visibleTmdbMatches.length > 0 && (
                <div className="flex flex-col gap-1 rounded-[10px] border border-border bg-surface-tint/60 p-1.5">
                  <span className="text-[0.7rem] font-semibold text-ink-muted px-1 flex items-center gap-1">
                    <Film size={11} />
                    Link from TMDB (with poster &amp; year)
                  </span>
                  {visibleTmdbMatches.map((match) => (
                    <button
                      key={`${match.mediaType}-${match.tmdbId}`}
                      type="button"
                      disabled={creating}
                      className="w-full flex items-center gap-2 p-1.5 rounded-[8px] border-0 bg-transparent text-left hover:bg-surface transition-colors"
                      onClick={() => void handleCreateInline(match)}
                    >
                      <MoviePoster posterPath={match.posterPath} title={match.title} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[0.82rem] font-semibold text-ink truncate">
                          {match.title}
                          {match.releaseYear ? ` (${match.releaseYear})` : ''}
                        </div>
                        <div className="text-[0.7rem] text-ink-muted">
                          {match.mediaType === 'tv' ? 'TV Show' : 'Movie'} · TMDB
                        </div>
                      </div>
                      <Plus size={13} className="text-blue shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="btn btn-secondary btn-sm w-full justify-start"
                disabled={creating}
                onClick={() => void handleCreateInline()}
              >
                <Plus size={13} />
                {creating
                  ? 'Saving...'
                  : `Save “${trimmed}” as ${getSubjectTypeLabel(effectiveCreateKind).toLowerCase()}`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
