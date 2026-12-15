import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Film, Loader2, Plus, X } from 'lucide-react';
import { useStore } from '../../data/store';
import {
  formatTitleWithYear,
  searchTmdbTitles,
  type TmdbSearchMatch,
} from '../../lib/tmdb';
import type { SubjectKind, SubjectRecord } from '../../types/domain';
import {
  findExactSubjectMatches,
  getSubjectPlaceContext,
  normalizeSubjectMatchKey,
} from '../../utils/reviewLinking';
import { sortSubjectsNewestFirst } from '../../utils/subjects';
import { MoviePoster } from '../MoviePoster';

type SubjectDraft = Pick<
  SubjectRecord,
  'name' | 'kind' | 'tmdbId' | 'tmdbMediaType' | 'releaseYear' | 'posterPath'
>;

interface SubjectComboboxProps {
  id: string;
  label: string;
  placeholder?: string;
  valueId: string;
  valueName: string;
  filterKind?: SubjectKind;
  defaultCreateKind?: SubjectKind;
  allowFreeText?: boolean;
  explicitSelection?: boolean;
  contextPlaceId?: string;
  required?: boolean;
  autoFocus?: boolean;
  hint?: string;
  draftSelected?: boolean;
  onDraftSubject?: (draft: SubjectDraft) => void;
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
  explicitSelection = false,
  contextPlaceId,
  required = false,
  autoFocus = false,
  hint,
  draftSelected = false,
  onDraftSubject,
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createKind, setCreateKind] = useState<SubjectKind>(filterKind ?? defaultCreateKind);

  // Live TMDB search when creating a Movie/Show inline
  const [tmdbMatches, setTmdbMatches] = useState<TmdbSearchMatch[]>([]);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [tmdbQueryLoaded, setTmdbQueryLoaded] = useState('');

  const effectiveCreateKind = filterKind ?? createKind;
  const isMovieCreateKind = getSubjectReviewBucket(effectiveCreateKind) === 'movies';

  const subjectMap = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const candidates = useMemo(() => {
    const basePool = filterKind
      ? data.subjects.filter((s) => s.kind === filterKind)
      : data.subjects;
    const pool = sortSubjectsNewestFirst(basePool);
    const q = normalizeSubjectMatchKey(valueName);
    if (contextPlaceId || q) {
      const score = (s: SubjectRecord) =>
        Number(normalizeSubjectMatchKey(s.name) === q) * 2 +
        Number(Boolean(contextPlaceId && (s.parentPlaceId === contextPlaceId || s.id === contextPlaceId)));
      pool.sort((a, b) => score(b) - score(a));
    }
    if (!q) return pool;
    return pool.filter((s) => {
      const placeContext = getSubjectPlaceContext(s, subjectMap);
      return (
        normalizeSubjectMatchKey(s.name).includes(q) ||
        getSubjectTypeLabel(s.kind).toLowerCase().includes(q) ||
        Boolean(placeContext && placeContext.toLowerCase().includes(q))
      );
    });
  }, [contextPlaceId, data.subjects, filterKind, getSubjectTypeLabel, subjectMap, valueName]);

  const trimmed = valueName.trim();
  const exactMatches = useMemo(
    () => findExactSubjectMatches(data.subjects, trimmed, filterKind),
    [data.subjects, trimmed, filterKind]
  );
  const hasExactMatch = exactMatches.length > 0;
  const hasSameKindExactMatch = useMemo(() => {
    if (!trimmed) return false;
    const key = normalizeSubjectMatchKey(trimmed);
    return data.subjects.some(
      (s) => s.kind === effectiveCreateKind && normalizeSubjectMatchKey(s.name) === key
    );
  }, [data.subjects, effectiveCreateKind, trimmed]);

  const canCreate = Boolean(trimmed && !valueId && !draftSelected);
  // The outing editor can distinguish same-name dishes by their chosen restaurant.
  const allowAnotherVenue = Boolean(onDraftSubject && !filterKind && explicitSelection);
  const duplicateKind = hasSameKindExactMatch && !(allowAnotherVenue && effectiveCreateKind === 'menu_item');

  const closePopup = (restoreFocus = false) => {
    if (restoreFocus) inputRef.current?.focus({ preventScroll: true });
    setOpen(false);
    setActiveIndex(-1);
  };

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
    if (!open || !canCreate || !isMovieCreateKind || hasSameKindExactMatch || trimmed.length < 2) {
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
  }, [open, canCreate, isMovieCreateKind, hasSameKindExactMatch, trimmed]);

  const clampedActiveIndex =
    open && activeIndex >= 0 && activeIndex < candidates.length ? activeIndex : -1;
  const activeOptionId =
    clampedActiveIndex >= 0 ? `${id}-opt-${candidates[clampedActiveIndex].id}` : undefined;

  useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  const handleInputChange = (nextText: string) => {
    const matches = findExactSubjectMatches(data.subjects, nextText, filterKind);
    if (!explicitSelection && matches.length === 1) {
      onChange({ subjectId: matches[0].id, subjectName: matches[0].name });
    } else {
      onChange({ subjectId: '', subjectName: nextText });
    }
    setCreateError(null);
    setActiveIndex(-1);
    setOpen(true);
  };

  const selectSubject = (subject: SubjectRecord) => {
    onChange({ subjectId: subject.id, subjectName: subject.name });
    setCreateError(null);
    closePopup(true);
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
    } else if (e.key === 'Enter' && open && clampedActiveIndex >= 0) {
      e.preventDefault();
      selectSubject(candidates[clampedActiveIndex]);
    }
  };

  const handleCreateInline = async (tmdbMatch?: TmdbSearchMatch) => {
    if (!canCreate || duplicateKind || creating) return;
    const draft: SubjectDraft = {
      name: tmdbMatch ? tmdbMatch.title : trimmed,
      kind: effectiveCreateKind,
      tmdbId: tmdbMatch?.tmdbId,
      tmdbMediaType: tmdbMatch?.mediaType,
      releaseYear: tmdbMatch?.releaseYear,
      posterPath: tmdbMatch?.posterPath,
    };
    if (onDraftSubject) {
      onDraftSubject(draft);
      closePopup(true);
      return;
    }

    inputRef.current?.focus({ preventScroll: true });
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createSubject({ ...draft, tagIds: [] });
      if (created) {
        onChange({ subjectId: created.id, subjectName: created.name });
        closePopup(Boolean(containerRef.current?.contains(document.activeElement)));
      } else {
        setCreateError('Could not save this item. Try again.');
      }
    } finally {
      setCreating(false);
    }
  };

  const selectedSubject = valueId ? subjectMap.get(valueId) : undefined;
  const selectedPlaceContext = selectedSubject
    ? getSubjectPlaceContext(selectedSubject, subjectMap)
    : undefined;
  const visibleTmdbMatches =
    isMovieCreateKind && !hasSameKindExactMatch && tmdbQueryLoaded === trimmed ? tmdbMatches : [];
  const showListbox = open && candidates.length > 0;
  const showCreatePanel = open && canCreate;
  const showHint = Boolean(valueId || draftSelected || (trimmed ? allowFreeText : hint));

  return (
    <div
      ref={containerRef}
      className="field"
      style={{ position: 'relative' }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) closePopup();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        closePopup(true);
      }}
    >
      <label id={`${id}-label`} htmlFor={id}>{label}</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          ref={inputRef}
          id={id}
          className="input select-combobox"
          style={{ paddingRight: 34 }}
          value={valueName}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          required={required}
          readOnly={creating}
          data-autofocus={autoFocus ? '' : undefined}
          autoComplete="off"
          role="combobox"
          aria-expanded={showListbox}
          aria-controls={showListbox ? `${id}-listbox` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-describedby={showHint ? `${id}-hint` : undefined}
        />
        {valueName ? (
          <button
            type="button"
            className="icon-btn"
            style={{ position: 'absolute', right: 4, width: 26, height: 26 }}
            aria-label="Clear selection"
            disabled={creating}
            onClick={() => {
              onChange({ subjectId: '', subjectName: '' });
              setCreateError(null);
              closePopup(true);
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

      {valueId && selectedSubject && (
        <span className="field-hint" id={`${id}-hint`}>
          Linked to saved {getSubjectTypeLabel(selectedSubject.kind).toLowerCase()}
          {selectedPlaceContext ? ` · ${selectedPlaceContext}` : ''}.
        </span>
      )}
      {draftSelected && (
        <span className="field-hint" id={`${id}-hint`}>A new reusable item will be saved with this memory.</span>
      )}
      {!valueId && !draftSelected && trimmed && exactMatches.length > 1 && (
        <span className="field-hint" id={`${id}-hint`}>
          {exactMatches.length} saved items match “{trimmed}” — pick the right place from the list above.
        </span>
      )}
      {!valueId && !draftSelected && trimmed && exactMatches.length <= 1 && allowFreeText && (
        <span className="field-hint" id={`${id}-hint`}>
          {hasExactMatch ? 'Select a match to link it, or keep this as text.' : 'Use this name as plain text or add a reusable item.'}
        </span>
      )}
      {!valueId && !draftSelected && !trimmed && hint && (
        <span className="field-hint" id={`${id}-hint`}>{hint}</span>
      )}

      {(showListbox || showCreatePanel) && (
        <div
          className="absolute top-[calc(100%+4px)] left-0 right-0 z-40 bg-surface border border-border-strong rounded-[14px] shadow-float p-2 flex flex-col gap-1 max-h-[300px] overflow-y-auto"
          onMouseDown={(e) => e.preventDefault()}
        >
          {showListbox && (
            <div id={`${id}-listbox`} role="listbox" aria-labelledby={`${id}-label`} className="flex flex-col gap-0.5">
              {candidates.map((sub, idx) => {
                const isHighlighted = idx === clampedActiveIndex;
                const placeContext = getSubjectPlaceContext(sub, subjectMap);
                return (
                  <button
                    key={sub.id}
                    id={`${id}-opt-${sub.id}`}
                    type="button"
                    tabIndex={-1}
                    role="option"
                    aria-selected={valueId === sub.id}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] border-0 text-left text-[0.84rem] transition-colors ${
                      isHighlighted
                        ? 'bg-blue-soft text-ink'
                        : 'bg-transparent text-ink hover:bg-surface-tint'
                    }`}
                    style={{ fontWeight: valueId === sub.id ? 600 : 500 }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectSubject(sub)}
                  >
                    <span className="truncate">{formatTitleWithYear(sub.name, sub.releaseYear)}</span>
                    <span className="max-w-[55%] [overflow-wrap:anywhere] text-[0.72rem] text-ink-muted">
                      {[
                        getSubjectTypeLabel(sub.kind),
                        sub.parentPlaceId && placeContext
                          ? `at ${placeContext}`
                          : sub.kind === 'place'
                            ? placeContext
                            : sub.date,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {showCreatePanel && (
            <div
              className={`flex flex-col gap-2 ${
                candidates.length > 0 ? 'border-t border-border pt-2 mt-1' : ''
              }`}
            >
              {!filterKind && (!hasExactMatch || allowAnotherVenue) && (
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
                          disabled={creating}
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
                <div role="status" className="flex items-center gap-1.5 px-1 text-[0.75rem] text-ink-muted">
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

              {hasExactMatch && (!allowAnotherVenue || duplicateKind) ? (
                <span className="field-hint">
                  {exactMatches.length > 1
                    ? `${exactMatches.length} saved items match “${trimmed}” — select the right one above.`
                    : 'Select the matching item above to reuse it.'}
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm w-full justify-start"
                  disabled={creating}
                  onClick={() => void handleCreateInline()}
                >
                  <Plus size={13} />
                  {creating
                    ? 'Saving...'
                    : `${onDraftSubject ? 'Use' : 'Save'} “${trimmed}” as ${getSubjectTypeLabel(effectiveCreateKind).toLowerCase()}`}
                </button>
              )}
              {createError && <span className="field-hint" role="alert">{createError}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
