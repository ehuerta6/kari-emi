import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useStore } from '../../data/store';
import { searchTmdbTitles, type TmdbSearchMatch, type TmdbSearchResponse } from '../../lib/tmdb';
import type {
  MemberId,
  PlaceLocation,
  SubjectKind,
  SubjectRecord,
  TmdbMediaType,
  TryStatus,
} from '../../types/domain';
import { getTodayLocalDate } from '../../utils/dates';
import { findExactSubjectMatches, getSubjectPlaceContext } from '../../utils/reviewLinking';
import { HalfStarPicker } from '../HalfStarRating';
import { PendingPhotoPicker, PhotoStrip } from '../PhotoStrip';
import { MemberSegmentedPicker } from './MemberSegmentedPicker';
import { PlaceLocationsEditor, type LocationDraft } from './PlaceLocationsEditor';
import { SubjectCombobox } from './SubjectCombobox';
import { TagsPickerField } from './TagsPickerField';
import { TmdbResultsPanel, TmdbTitleSearchInput } from './TmdbTitleSearchField';

interface SubjectFormProps {
  existing?: SubjectRecord;
  defaultKind?: SubjectKind;
  lockKind?: boolean;
  defaultParentPlaceId?: string;
  defaultName?: string;
  onClose: () => void;
}

interface TmdbSearchState {
  query: string;
  status: 'loading' | 'success' | 'error';
  response?: TmdbSearchResponse;
}

function makeDraftId(): string {
  return `loc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildInitialLocationDrafts(existing?: SubjectRecord): LocationDraft[] {
  if (existing?.locations && existing.locations.length > 0) {
    return existing.locations.map((loc) => ({
      id: loc.id,
      label: loc.label ?? '',
      address: loc.address,
    }));
  }
  if (existing?.location?.trim()) {
    return [{ id: makeDraftId(), label: '', address: existing.location.trim() }];
  }
  return [{ id: makeDraftId(), label: '', address: '' }];
}

export const SubjectForm: React.FC<SubjectFormProps> = ({
  existing,
  defaultKind = 'place',
  lockKind = false,
  defaultParentPlaceId = '',
  defaultName = '',
  onClose,
}) => {
  const {
    data,
    currentUserId,
    subjectTypes,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    placeLocationsLoaded,
    isLocalDemo,
    createTaxonomy,
    createSubject,
    updateSubject,
    createReview,
    addEntityPhoto,
  } = useStore();
  const lockedLabel = getSubjectTypeLabel(defaultKind).toLowerCase();
  const initialParentId = existing?.parentPlaceId ?? defaultParentPlaceId;
  const initialParent = initialParentId
    ? data.subjects.find((s) => s.id === initialParentId)
    : undefined;

  const [name, setName] = useState(existing?.name ?? defaultName);
  const [kind, setKind] = useState<SubjectKind>(existing?.kind ?? defaultKind);
  const [tryStatus, setTryStatus] = useState<TryStatus>(existing?.tryStatus ?? 'tried');
  const [parentPlaceId, setParentPlaceId] = useState(initialParentId);
  const [parentPlaceName, setParentPlaceName] = useState(initialParent?.name ?? '');
  const [locationDrafts, setLocationDrafts] = useState<LocationDraft[]>(() =>
    buildInitialLocationDrafts(existing)
  );
  const [locationsEdited, setLocationsEdited] = useState(false);

  // Unified TMDB search state (activates directly as you type in the movie title field)
  const [tmdbId, setTmdbId] = useState<number | undefined>(existing?.tmdbId);
  const [tmdbMediaType, setTmdbMediaType] = useState<TmdbMediaType | undefined>(
    existing?.tmdbMediaType
  );
  const [releaseYear, setReleaseYear] = useState<string>(
    existing?.releaseYear ? String(existing.releaseYear) : ''
  );
  const [posterPath, setPosterPath] = useState<string | undefined>(existing?.posterPath);
  const [tmdbDropdownOpen, setTmdbDropdownOpen] = useState(false);
  const [tmdbSearch, setTmdbSearch] = useState<TmdbSearchState>();
  const [activeTmdbIndex, setActiveTmdbIndex] = useState(-1);
  const comboboxRef = useRef<HTMLDivElement | null>(null);
  const movieTitleRef = useRef<HTMLInputElement>(null);
  const releaseYearFromTmdbRef = useRef(false);

  // Optional 1-step inline review when creating a new tried/watched item
  const [quickAuthorId, setQuickAuthorId] = useState<MemberId>(currentUserId ?? 'kari');
  const [quickRating, setQuickRating] = useState<number | undefined>(undefined);
  const [quickReviewText, setQuickReviewText] = useState('');
  const [savedSubject, setSavedSubject] = useState<SubjectRecord>();
  const quickReviewNoteRef = useRef<HTMLInputElement>(null);

  const [pendingPhotos, setPendingPhotos] = useState<File[]>([]);
  const [date, setDate] = useState(existing?.date ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showNewType, setShowNewType] = useState(false);
  const [newTypeInput, setNewTypeInput] = useState('');
  const [addingType, setAddingType] = useState(false);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(existing && (existing.notes || existing.date || existing.tagIds.length > 0))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isMovieKind = getSubjectReviewBucket(kind) === 'movies';
  const subjectMap = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );
  const duplicateCatalogMatches = useMemo(() => {
    if (existing) return [];
    const matches = findExactSubjectMatches(data.subjects, name, kind);
    if (kind === 'menu_item' && parentPlaceId) {
      return matches.filter((m) => !m.parentPlaceId || m.parentPlaceId === parentPlaceId);
    }
    return matches;
  }, [existing, data.subjects, name, kind, parentPlaceId]);
  const canEditLocations =
    !existing ||
    (placeLocationsLoaded &&
      (isLocalDemo || existing.kind !== 'place' || existing.locations !== undefined));
  const canChangeKind = !lockKind && (existing?.kind !== 'place' || canEditLocations);

  const cleanTmdbQuery = isMovieKind && tmdbDropdownOpen && !tmdbId ? name.trim() : '';
  const activeSearch = tmdbSearch?.query === cleanTmdbQuery ? tmdbSearch : undefined;
  const tmdbResponse = activeSearch?.status === 'success' ? activeSearch.response : undefined;
  const tmdbResults = tmdbResponse?.results ?? [];
  const tmdbLoading = cleanTmdbQuery.length >= 2 && activeSearch?.status === 'loading';
  const tmdbFailed = cleanTmdbQuery.length >= 2 && activeSearch?.status === 'error';
  const isTmdbComboboxActive = isMovieKind && !tmdbId;
  const isListboxOpen = isTmdbComboboxActive && tmdbDropdownOpen && tmdbResults.length > 0;

  useEffect(() => {
    if (savedSubject) quickReviewNoteRef.current?.focus();
  }, [savedSubject]);

  useEffect(() => {
    if (!isMovieKind || cleanTmdbQuery.length < 2) return;

    const controller = new AbortController();
    setTmdbSearch({ query: cleanTmdbQuery, status: 'loading' });
    setActiveTmdbIndex(-1);

    const timer = window.setTimeout(async () => {
      try {
        const response = await searchTmdbTitles(cleanTmdbQuery, controller.signal);
        if (!controller.signal.aborted) {
          setTmdbSearch({ query: cleanTmdbQuery, status: 'success', response });
        }
      } catch {
        if (!controller.signal.aborted) {
          setTmdbSearch({ query: cleanTmdbQuery, status: 'error' });
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isMovieKind, cleanTmdbQuery]);

  // Close TMDB dropdown on outside click
  useEffect(() => {
    if (!tmdbDropdownOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target as Node)) {
        setTmdbDropdownOpen(false);
        setActiveTmdbIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [tmdbDropdownOpen]);

  const handleKindChange = (nextKind: SubjectKind) => {
    setKind(nextKind);
    if (getSubjectReviewBucket(nextKind) !== 'movies') {
      setTmdbId(undefined);
      setTmdbMediaType(undefined);
      setPosterPath(undefined);
      setTmdbDropdownOpen(false);
      setTmdbSearch(undefined);
      setActiveTmdbIndex(-1);
      if (releaseYearFromTmdbRef.current) {
        setReleaseYear('');
        releaseYearFromTmdbRef.current = false;
      }
    }
  };

  const handleAddInlineType = async () => {
    const clean = newTypeInput.trim();
    if (!clean || addingType) return;
    setAddingType(true);
    setTypeError(null);
    try {
      const created = await createTaxonomy('subject_kind', clean, 'other');
      if (!created) {
        setTypeError('Could not add that type. Check your database migration or connection.');
        return;
      }
      handleKindChange(created.slug);
      setNewTypeInput('');
      setShowNewType(false);
    } finally {
      setAddingType(false);
    }
  };

  const handleMovieTitleChange = (nextVal: string) => {
    setName(nextVal);
    if (tmdbId) {
      setTmdbId(undefined);
      setTmdbMediaType(undefined);
      setPosterPath(undefined);
      if (releaseYearFromTmdbRef.current) {
        setReleaseYear('');
        releaseYearFromTmdbRef.current = false;
      }
    }
    setActiveTmdbIndex(-1);
    setTmdbDropdownOpen(true);
  };

  const handleSelectTmdbMatch = (match: TmdbSearchMatch) => {
    setName(match.title);
    setTmdbId(match.tmdbId);
    setTmdbMediaType(match.mediaType);
    setReleaseYear(match.releaseYear ? String(match.releaseYear) : '');
    releaseYearFromTmdbRef.current = Boolean(match.releaseYear);
    setPosterPath(match.posterPath);
    setTmdbDropdownOpen(false);
    setTmdbSearch(undefined);
    setActiveTmdbIndex(-1);
  };

  const openTmdbSearch = () => {
    setTmdbDropdownOpen(true);
    movieTitleRef.current?.focus();
  };

  const handleUnlinkTmdb = () => {
    setTmdbId(undefined);
    setTmdbMediaType(undefined);
    setPosterPath(undefined);
    if (releaseYearFromTmdbRef.current) {
      setReleaseYear('');
      releaseYearFromTmdbRef.current = false;
    }
    setTmdbSearch(undefined);
    setActiveTmdbIndex(-1);
    openTmdbSearch();
  };

  const handleTmdbKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isTmdbComboboxActive || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === 'Escape' && tmdbDropdownOpen) {
      e.preventDefault();
      e.stopPropagation();
      setTmdbDropdownOpen(false);
      setActiveTmdbIndex(-1);
      return;
    }

    if (!isListboxOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveTmdbIndex((prev) => (prev + 1) % tmdbResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveTmdbIndex((prev) => (prev <= 0 ? tmdbResults.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeTmdbIndex >= 0 && tmdbResults[activeTmdbIndex]) {
      e.preventDefault();
      handleSelectTmdbMatch(tmdbResults[activeTmdbIndex]);
    }
  };

  const updateLocationDraft = (id: string, field: 'label' | 'address', value: string) => {
    setLocationsEdited(true);
    setLocationDrafts((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const addLocationDraft = () => {
    setLocationsEdited(true);
    setLocationDrafts((prev) => [...prev, { id: makeDraftId(), label: '', address: '' }]);
  };

  const removeLocationDraft = (id: string) => {
    setLocationsEdited(true);
    setLocationDrafts((prev) => {
      const next = prev.filter((row) => row.id !== id);
      return next.length > 0 ? next : [{ id: makeDraftId(), label: '', address: '' }];
    });
  };

  const showQuickReview = !existing && tryStatus === 'tried';

  const saveQuickReview = (subject: SubjectRecord) =>
    createReview({
      authorId: quickAuthorId,
      subjectId: subject.id,
      subjectName: subject.name,
      rating: quickRating,
      text: quickReviewText.trim() || undefined,
      date: subject.date || getTodayLocalDate(),
      tagIds: subject.tagIds,
    });

  const hasQuickReview = quickRating !== undefined || quickReviewText.trim().length > 0;
  const reviewSaveError = 'Your review couldn’t be saved. You can retry or skip it.';

  const retryQuickReview = async () => {
    if (!savedSubject || !hasQuickReview || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (await saveQuickReview(savedSubject)) onClose();
      else setError(reviewSaveError);
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError(`Add a name for this ${getSubjectTypeLabel(kind).toLowerCase()}.`);
      return;
    }

    const parsedYear = releaseYear.trim() ? Number.parseInt(releaseYear.trim(), 10) : undefined;
    if (
      isMovieKind &&
      releaseYear.trim() &&
      (!Number.isFinite(parsedYear) || (parsedYear ?? 0) < 1880 || (parsedYear ?? 0) > 2100)
    ) {
      setShowMore(true);
      setError('Enter a valid 4-digit release year (e.g. 2023).');
      return;
    }

    const cleanedLocations: PlaceLocation[] =
      kind === 'place'
        ? locationDrafts
            .map((row) => ({
              id: row.id,
              label: row.label.trim() || undefined,
              address: row.address.trim(),
              sortOrder: 0,
            }))
            .filter((row) => row.address.length > 0)
            .map((row, idx) => ({ ...row, sortOrder: idx }))
        : [];

    const saveLocations =
      canEditLocations &&
      (kind === 'place' || existing?.kind === 'place') &&
      (locationsEdited || existing?.kind !== kind);
    const payload = {
      name: name.trim(),
      kind,
      tryStatus,
      parentPlaceId: kind === 'menu_item' && parentPlaceId ? parentPlaceId : undefined,
      ...(saveLocations ? { locations: cleanedLocations } : {}),
      tmdbId: isMovieKind ? tmdbId : undefined,
      tmdbMediaType: isMovieKind ? tmdbMediaType : undefined,
      releaseYear: isMovieKind ? parsedYear : undefined,
      posterPath: isMovieKind ? posterPath : undefined,
      date: date.trim() || undefined,
      notes: notes.trim() || undefined,
      tagIds,
    };
    setSaving(true);
    try {
      if (existing) {
        const ok = await updateSubject(existing.id, payload);
        if (ok) onClose();
        else setError('Could not save this card. Check your connection and try again.');
        return;
      }

      const created = await createSubject(payload);
      if (!created) {
        setError('Could not save this item. Check your connection and try again.');
        return;
      }
      for (const file of pendingPhotos) {
        await addEntityPhoto('subject', created.id, file);
      }
      if (showQuickReview && hasQuickReview && !(await saveQuickReview(created))) {
        setSavedSubject(created);
        setError(reviewSaveError);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const triedLabel = isMovieKind ? 'Watched' : kind === 'place' ? 'Visited' : 'Tried';
  const wantLabel = isMovieKind ? 'Want to watch' : 'Want to try';

  const activeOptionId =
    isListboxOpen && activeTmdbIndex >= 0 && tmdbResults[activeTmdbIndex]
      ? `tmdb-option-${tmdbResults[activeTmdbIndex].mediaType}-${tmdbResults[activeTmdbIndex].tmdbId}`
      : undefined;

  useEffect(() => {
    if (activeOptionId) {
      document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeOptionId]);

  const tmdbLiveStatus = !isTmdbComboboxActive || !tmdbDropdownOpen
    ? ''
    : tmdbLoading
      ? 'Searching TMDB...'
      : tmdbFailed || tmdbResponse?.unavailable
        ? 'TMDB is offline. You can still save the title manually.'
        : tmdbResponse && tmdbResults.length === 0 && cleanTmdbQuery.length >= 2
          ? 'No TMDB matches found.'
          : tmdbResults.length > 0
            ? `${tmdbResults.length} TMDB results available.`
            : '';

  const movieTitleInput = (
    <TmdbTitleSearchInput
      inputRef={movieTitleRef}
      name={name}
      tmdbLoading={tmdbLoading}
      isTmdbComboboxActive={isTmdbComboboxActive}
      isListboxOpen={isListboxOpen}
      activeOptionId={activeOptionId}
      onNameChange={handleMovieTitleChange}
      onFocus={() => {
        if (!existing && !tmdbId && name.trim().length >= 2) {
          setTmdbDropdownOpen(true);
        }
      }}
      onKeyDown={handleTmdbKeyDown}
      onClear={() => {
        setName('');
        handleUnlinkTmdb();
        setTmdbDropdownOpen(false);
      }}
    />
  );

  const quickReviewFields = (
    <div className="rounded-xl border border-border bg-surface-tint/50 p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.8rem] font-semibold text-ink">
          Quick review (optional)
        </span>
        <MemberSegmentedPicker
          value={quickAuthorId}
          onChange={setQuickAuthorId}
          ariaLabel="Quick review author"
          compact
        />
      </div>
      <HalfStarPicker value={quickRating} onChange={setQuickRating} />
      <input
        ref={quickReviewNoteRef}
        type="text"
        className="input"
        value={quickReviewText}
        onChange={(e) => setQuickReviewText(e.target.value)}
        placeholder={
          isMovieKind
            ? 'Quick thought about this movie or show...'
            : 'Quick thought about this spot...'
        }
        aria-label="Quick review note"
      />
    </div>
  );

  if (savedSubject) {
    return (
      <form
        className="form-grid"
        onSubmit={(event) => {
          event.preventDefault();
          void retryQuickReview();
        }}
      >
        <p className="m-0" role="status">Saved “{savedSubject.name}”.</p>
        {quickReviewFields}
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-footer justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Skip review
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !hasQuickReview}>
            Retry review
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if (!e.defaultPrevented && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          void submit();
        }
      }}
    >
      {/* Unified title input + TMDB autocomplete container */}
      <div ref={comboboxRef} className="flex flex-col gap-2">
        {lockKind ? (
          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sub-name">
                {isMovieKind ? 'Search movie or show *' : 'Name *'}
              </label>
              {isMovieKind && existing && !tmdbId && name.trim().length >= 2 && !tmdbDropdownOpen && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.74rem]"
                  onClick={openTmdbSearch}
                >
                  <Search size={12} />
                  Link TMDB
                </button>
              )}
            </div>
            {isMovieKind ? (
              movieTitleInput
            ) : (
              <input
                id="sub-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  kind === 'place'
                    ? 'e.g. Taco Bell, Downtown Corner Café...'
                    : kind === 'menu_item'
                      ? 'e.g. Crunchwrap Supreme, Iced Matcha...'
                      : 'e.g. Bowling night...'
                }
                required
                data-autofocus
              />
            )}
          </div>
        ) : (
          <div className="form-row-2">
            <div className="field">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sub-name">Name *</label>
                {isMovieKind && existing && !tmdbId && name.trim().length >= 2 && !tmdbDropdownOpen && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.74rem]"
                    onClick={openTmdbSearch}
                  >
                    <Search size={12} />
                    Link TMDB
                  </button>
                )}
              </div>
              {isMovieKind ? (
                movieTitleInput
              ) : (
                <input
                  id="sub-name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Taco Bell, Crunchwrap, Past Lives..."
                  required
                  data-autofocus
                />
              )}
            </div>

            <div className="field">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sub-kind">Type *</label>
                {canChangeKind && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm !min-h-0 !py-0.5 !px-1.5 text-[0.74rem]"
                    onClick={() => {
                      setShowNewType((prev) => !prev);
                      setTypeError(null);
                    }}
                  >
                    {showNewType ? <X size={12} /> : <Plus size={12} />}
                    {showNewType ? 'Cancel' : 'New'}
                  </button>
                )}
              </div>
              <select
                id="sub-kind"
                className="select"
                value={kind}
                disabled={!canChangeKind}
                onChange={(e) => handleKindChange(e.target.value as SubjectKind)}
              >
                {subjectTypes.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {canChangeKind && showNewType && (
          <div className="rounded-xl border border-border bg-surface-tint/60 p-2.5 flex flex-col gap-1.5">
            <div className="inline-tag-add">
              <input
                type="text"
                className="input"
                value={newTypeInput}
                onChange={(e) => setNewTypeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddInlineType();
                  }
                }}
                placeholder="New type (e.g. Anime, Board game)..."
                aria-label="New type name"
                disabled={addingType}
                autoFocus
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleAddInlineType()}
                disabled={addingType || !newTypeInput.trim()}
              >
                <Plus size={14} />
                Add
              </button>
            </div>
            {typeError && (
              <p className="m-0 text-[0.76rem] text-danger" role="alert">
                {typeError}
              </p>
            )}
          </div>
        )}

        {isMovieKind && (
          <TmdbResultsPanel
            name={name}
            releaseYear={releaseYear}
            posterPath={posterPath}
            tmdbId={tmdbId}
            tmdbMediaType={tmdbMediaType}
            tmdbLiveStatus={tmdbLiveStatus}
            isListboxOpen={isListboxOpen}
            tmdbResults={tmdbResults}
            activeTmdbIndex={activeTmdbIndex}
            showOfflineNotice={!tmdbId && tmdbDropdownOpen && Boolean(tmdbFailed || tmdbResponse?.unavailable)}
            onActiveIndexChange={setActiveTmdbIndex}
            onSelectMatch={handleSelectTmdbMatch}
            onUnlink={handleUnlinkTmdb}
          />
        )}
      </div>

      {duplicateCatalogMatches.length > 0 && (
        <div
          className="rounded-[12px] border border-amber-300 bg-amber-50/90 px-3 py-2 text-[0.82rem] text-amber-950 flex items-start gap-2"
          role="status"
          aria-live="polite"
        >
          <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="m-0 font-semibold">
              “{duplicateCatalogMatches[0].name}” is already saved as a{' '}
              {getSubjectTypeLabel(kind).toLowerCase()}
              {duplicateCatalogMatches
                .map((m) => getSubjectPlaceContext(m, subjectMap))
                .filter(Boolean)
                .join(', ')
                ? ` (${duplicateCatalogMatches
                    .map((m) => getSubjectPlaceContext(m, subjectMap))
                    .filter(Boolean)
                    .join(', ')})`
                : ''}
              .
            </p>
            <p className="m-0 mt-0.5 text-[0.76rem] text-amber-900/85">
              {kind === 'menu_item' && !parentPlaceId
                ? 'If this is at a different spot, set Parent place below so both stay distinct.'
                : 'Make sure you actually want a second catalog entry instead of reusing the existing one.'}
            </p>
          </div>
        </div>
      )}

      {kind === 'menu_item' && (
        <SubjectCombobox
          id="sub-parent"
          label="Parent place (optional)"
          placeholder="Search or create a place..."
          valueId={parentPlaceId}
          valueName={parentPlaceName}
          filterKind="place"
          defaultCreateKind="place"
          onChange={(next) => {
            setParentPlaceId(next.subjectId);
            setParentPlaceName(next.subjectName);
          }}
        />
      )}

      {kind === 'place' && !canEditLocations && (
        <p className="form-error" role="status">
          We couldn’t load the saved locations. Your other edits can still be saved.
        </p>
      )}

      {kind === 'place' && canEditLocations && (
        <PlaceLocationsEditor
          drafts={locationDrafts}
          onAdd={addLocationDraft}
          onUpdate={updateLocationDraft}
          onRemove={removeLocationDraft}
        />
      )}

      {/* Clean 2-pill segmented Status toggle instead of dropdown */}
      <div className="field">
        <label>Status</label>
        <div className="segmented w-fit" role="group" aria-label="Status">
          <button
            type="button"
            className={`segmented-btn ${tryStatus === 'tried' ? 'active' : ''}`}
            aria-pressed={tryStatus === 'tried'}
            onClick={() => setTryStatus('tried')}
          >
            {triedLabel}
          </button>
          <button
            type="button"
            className={`segmented-btn ${tryStatus === 'want_to_try' ? 'active' : ''}`}
            aria-pressed={tryStatus === 'want_to_try'}
            onClick={() => setTryStatus('want_to_try')}
          >
            {wantLabel}
          </button>
        </div>
      </div>

      {showQuickReview && quickReviewFields}

      <div className="field">
        <label>Photos (optional, up to 3)</label>
        {existing ? (
          <PhotoStrip
            entityType="subject"
            entityId={existing.id}
            photos={data.subjects.find((s) => s.id === existing.id)?.photos ?? existing.photos}
            editable
          />
        ) : (
          <PendingPhotoPicker
            files={pendingPhotos}
            onChange={setPendingPhotos}
            disabled={saving}
          />
        )}
      </div>

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore
            ? 'Hide details'
            : isMovieKind
              ? 'More details (year, date watched, notes, tags)'
              : 'More details (date for Timeline, notes, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          {isMovieKind && (
            <div className="field">
              <label htmlFor="sub-release-year">Release year (optional)</label>
              <input
                id="sub-release-year"
                type="text"
                inputMode="numeric"
                maxLength={4}
                className="input max-w-[140px]"
                value={releaseYear}
                onChange={(e) => {
                  releaseYearFromTmdbRef.current = false;
                  setReleaseYear(e.target.value.replace(/[^0-9]/g, ''));
                }}
                placeholder="e.g. 2023"
              />
            </div>
          )}

          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sub-date">Date (optional — shows on Timeline)</label>
              {date && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.75rem]"
                  onClick={() => setDate('')}
                >
                  Clear date
                </button>
              )}
            </div>
            <input
              id="sub-date"
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sub-notes">Notes (optional)</label>
            <textarea
              id="sub-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes, highlights, or details..."
            />
          </div>

          <TagsPickerField
            tagIds={tagIds}
            onChange={setTagIds}
            existingAudit={
              existing
                ? { createdAt: existing.createdAt, createdBy: existing.createdBy }
                : undefined
            }
          />
        </>
      )}

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      <div className="modal-footer">
        <span className="modal-shortcut-hint" aria-hidden="true">
          ⌘/Ctrl + Enter to save
        </span>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {existing
              ? 'Save changes'
              : lockKind
                ? `Save ${lockedLabel}`
                : `Save ${getSubjectTypeLabel(kind).toLowerCase()}`}
          </button>
        </div>
      </div>
    </form>
  );
};
