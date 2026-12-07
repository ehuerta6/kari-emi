import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useStore } from '../../data/store';
import { searchTmdbTitles, type TmdbSearchMatch, type TmdbSearchResponse } from '../../lib/tmdb';
import type { PlaceLocation, SubjectKind, SubjectRecord, TmdbMediaType, TryStatus } from '../../types/domain';
import { MoviePoster } from '../MoviePoster';
import { PhotoStrip } from '../PhotoStrip';
import { SubjectCombobox } from './SubjectCombobox';
import { TagsPickerField } from './TagsPickerField';

interface SubjectFormProps {
  existing?: SubjectRecord;
  defaultKind?: SubjectKind;
  lockKind?: boolean;
  defaultParentPlaceId?: string;
  defaultName?: string;
  onClose: () => void;
}

interface LocationDraft {
  id: string;
  label: string;
  address: string;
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
    subjectTypes,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    placeLocationsLoaded,
    isLocalDemo,
    createTaxonomy,
    createSubject,
    updateSubject,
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

  // TMDB metadata & search state (only active when kind is in the movies bucket)
  const [tmdbId, setTmdbId] = useState<number | undefined>(existing?.tmdbId);
  const [tmdbMediaType, setTmdbMediaType] = useState<TmdbMediaType | undefined>(
    existing?.tmdbMediaType
  );
  const [releaseYear, setReleaseYear] = useState<string>(
    existing?.releaseYear ? String(existing.releaseYear) : ''
  );
  const [posterPath, setPosterPath] = useState<string | undefined>(existing?.posterPath);
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbSearch, setTmdbSearch] = useState<{ query: string; response: TmdbSearchResponse }>();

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
      setKind(created.slug);
      setNewTypeInput('');
      setShowNewType(false);
    } finally {
      setAddingType(false);
    }
  };

  const isMovieKind = getSubjectReviewBucket(kind) === 'movies';
  const canEditLocations =
    !existing ||
    (placeLocationsLoaded &&
      (isLocalDemo || existing.kind !== 'place' || existing.locations !== undefined));
  const canChangeKind = !lockKind && (existing?.kind !== 'place' || canEditLocations);
  const cleanTmdbQuery = tmdbQuery.trim();
  const tmdbResponse = tmdbSearch?.query === cleanTmdbQuery ? tmdbSearch.response : undefined;
  const tmdbLoading = cleanTmdbQuery.length >= 2 && !tmdbResponse;

  useEffect(() => {
    if (!isMovieKind || cleanTmdbQuery.length < 2) return;

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      try {
        const response = await searchTmdbTitles(cleanTmdbQuery, controller.signal);
        if (!controller.signal.aborted) setTmdbSearch({ query: cleanTmdbQuery, response });
      } catch {
        // The search was canceled when its query changed or the form closed.
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isMovieKind, cleanTmdbQuery]);

  const handleSelectTmdbMatch = (match: TmdbSearchMatch) => {
    setName(match.title);
    setTmdbId(match.tmdbId);
    setTmdbMediaType(match.mediaType);
    setReleaseYear(match.releaseYear ? String(match.releaseYear) : '');
    setPosterPath(match.posterPath);
    setTmdbQuery('');
    setTmdbSearch(undefined);
  };

  const handleUnlinkTmdb = () => {
    setTmdbId(undefined);
    setTmdbMediaType(undefined);
    setPosterPath(undefined);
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
      const saved = existing
        ? await updateSubject(existing.id, payload)
        : await createSubject(payload);
      if (saved) onClose();
      else setError('Could not save this card. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          void submit();
        }
      }}
    >
      {lockKind ? (
        <div className="field">
          <label htmlFor="sub-name">Name *</label>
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
                  : 'e.g. Past Lives, Bowling night...'
            }
            required
            data-autofocus
          />
        </div>
      ) : (
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="sub-name">Name *</label>
            <input
              id="sub-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Taco Bell, Crunchwrap, Past Lives..."
              required
              data-autofocus
            />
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
              onChange={(e) => setKind(e.target.value as SubjectKind)}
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
        <div className="rounded-xl border border-border bg-surface-tint/60 p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tmdb-search-input" className="text-[0.8rem] font-semibold text-ink">
              Match on TMDB (optional)
            </label>
            {!tmdbId && name.trim().length >= 2 && !tmdbQuery.trim() && (
              <button
                type="button"
                className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.75rem]"
                onClick={() => setTmdbQuery(name.trim())}
              >
                <Search size={12} />
                Search “{name.trim()}”
              </button>
            )}
          </div>

          {tmdbId && (
            <div className="flex items-center gap-3 rounded-lg border border-blue-border/80 bg-surface p-2">
              <MoviePoster posterPath={posterPath} title={name || 'Movie'} size="xs" />
              <div className="min-w-0 flex-1">
                <div className="text-[0.86rem] font-semibold text-ink truncate">
                  {name}
                  {releaseYear ? ` (${releaseYear})` : ''}
                </div>
                <div className="text-[0.74rem] text-ink-muted">
                  Linked · {tmdbMediaType === 'tv' ? 'TV Show' : 'Movie'}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleUnlinkTmdb}
                title="Unlink TMDB match (keeps your title and notes)"
              >
                <Unlink size={12} />
                Unlink
              </button>
            </div>
          )}

          <div className="relative">
            <div className="search-input-wrap w-full">
              {tmdbLoading ? (
                <Loader2 size={14} className="animate-spin text-ink-muted" aria-hidden="true" />
              ) : (
                <Search size={14} aria-hidden="true" />
              )}
              <input
                id="tmdb-search-input"
                type="text"
                className="search-input"
                value={tmdbQuery}
                onChange={(e) => setTmdbQuery(e.target.value)}
                placeholder={
                  tmdbId
                    ? 'Search another title to replace match...'
                    : 'Search by movie or show title...'
                }
                aria-label="Search TMDB by title"
              />
              {tmdbQuery && (
                <button
                  type="button"
                  className="icon-btn !w-6 !h-6"
                  aria-label="Clear TMDB search"
                  onClick={() => {
                    setTmdbQuery('');
                    setTmdbSearch(undefined);
                  }}
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {tmdbResponse?.unavailable && (
              <p className="mt-1.5 text-[0.76rem] text-ink-muted">
                TMDB search is unavailable right now — you can still enter the title and year manually.
              </p>
            )}

            {tmdbResponse && !tmdbResponse.unavailable && tmdbResponse.results.length === 0 && (
              <p className="mt-1.5 text-[0.76rem] text-ink-muted">
                No matches found for “{tmdbQuery.trim()}”. You can still save it manually.
              </p>
            )}

            {tmdbResponse && tmdbResponse.results.length > 0 && (
              <div
                className="mt-2 max-h-[240px] overflow-y-auto rounded-lg border border-border bg-surface divide-y divide-border/70"
                role="listbox"
                aria-label="TMDB search results"
              >
                {tmdbResponse.results.map((match) => (
                  <button
                    key={`${match.mediaType}-${match.tmdbId}`}
                    type="button"
                    role="option"
                    aria-selected={tmdbId === match.tmdbId && tmdbMediaType === match.mediaType}
                    className="w-full flex items-start gap-2.5 p-2 text-left hover:bg-surface-tint transition-colors cursor-pointer"
                    onClick={() => handleSelectTmdbMatch(match)}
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
                        <p className="text-[0.74rem] text-ink-muted line-clamp-2 mt-0.5 leading-snug">
                          {match.overview}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="sub-release-year">Release year (optional)</label>
            <input
              id="sub-release-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              className="input max-w-[140px]"
              value={releaseYear}
              onChange={(e) => setReleaseYear(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="e.g. 2023"
            />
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
        <div className="field">
          <div className="flex items-center justify-between gap-2">
            <label>Locations / branches (optional)</label>
            <button
              type="button"
              className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.76rem]"
              onClick={addLocationDraft}
            >
              <Plus size={12} />
              Add location
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {locationDrafts.map((row, idx) => (
              <div key={row.id} className="flex items-center gap-2 max-[520px]:flex-wrap">
                <input
                  type="text"
                  className="input flex-[0.75] min-w-[115px]"
                  value={row.label}
                  onChange={(e) => updateLocationDraft(row.id, 'label', e.target.value)}
                  placeholder={idx === 0 ? 'Label (e.g. Downtown)' : 'Branch label'}
                  aria-label={`Location ${idx + 1} label`}
                />
                <div className="relative flex-[1.45] min-w-[180px] flex items-center">
                  <MapPin
                    size={13}
                    className="pointer-events-none absolute left-2.5 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    className="input w-full !pl-7"
                    value={row.address}
                    onChange={(e) => updateLocationDraft(row.id, 'address', e.target.value)}
                    placeholder="Street address or Google Maps link"
                    aria-label={`Location ${idx + 1} address`}
                  />
                </div>
                {(locationDrafts.length > 1 || row.label || row.address) && (
                  <button
                    type="button"
                    className="icon-btn danger shrink-0"
                    onClick={() => removeLocationDraft(row.id)}
                    aria-label={`Remove location ${idx + 1}`}
                    title="Remove location"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <label htmlFor="sub-try-status">Status</label>
        <select
          id="sub-try-status"
          className="select"
          value={tryStatus}
          onChange={(e) => setTryStatus(e.target.value as TryStatus)}
        >
          <option value="tried">
            {isMovieKind ? 'Watched / Saved' : kind === 'place' ? 'Visited / Saved' : 'Tried / Saved'}
          </option>
          <option value="want_to_try">
            {isMovieKind ? 'Want to watch (Watchlist)' : 'Want to try'}
          </option>
        </select>
      </div>

      {existing && (
        <div className="field">
          <label>Photos (optional, up to 3)</label>
          <PhotoStrip
            entityType="subject"
            entityId={existing.id}
            photos={data.subjects.find((s) => s.id === existing.id)?.photos ?? existing.photos}
            editable
          />
        </div>
      )}

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore ? 'Hide details' : 'More details (date for Timeline, notes, tags)'}
        </button>
      </div>

      {showMore && (
        <>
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
