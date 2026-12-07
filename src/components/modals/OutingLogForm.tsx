import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import type { EventRecord, MemberId } from '../../types/domain';
import { getEditedEventStartsAt, getEventCalendarDate, getTodayLocalDate } from '../../utils/dates';
import {
  buildOutingReviewInputs,
  hasMemberReviewContent,
  resolveOutingTitle,
  type MemberReviewDraft,
} from '../../utils/outingFlow';
import { isMovieSubject } from '../../utils/subjects';
import { formatTitleWithYear } from '../../lib/tmdb';
import { HalfStarPicker } from '../HalfStarRating';
import { MoviePoster } from '../MoviePoster';
import { PendingPhotoPicker } from '../PhotoStrip';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { SubjectCombobox } from './SubjectCombobox';
import { TagsPickerField } from './TagsPickerField';

interface OutingLogFormProps {
  existingEvent?: EventRecord;
  defaultSubjectId?: string;
  defaultSubjectName?: string;
  defaultPlaceId?: string;
  defaultTitle?: string;
  onClose: () => void;
}

interface OutingSaveProgress {
  markedTriedSubjectId?: string;
  eventId?: string;
  uploadedPhotoIndexes: number[];
  savedReviews: Partial<Record<MemberId, string>>;
}

export const OutingLogForm: React.FC<OutingLogFormProps> = ({
  existingEvent,
  defaultSubjectId = '',
  defaultSubjectName,
  defaultPlaceId = '',
  defaultTitle = '',
  onClose,
}) => {
  const {
    data,
    profiles,
    getSubjectReviewBucket,
    createEvent,
    createReview,
    updateSubject,
    addEntityPhoto,
  } = useStore();

  const resolvedDefaultSubjectId = defaultSubjectId || existingEvent?.placeId || '';
  const initialSubject = resolvedDefaultSubjectId
    ? data.subjects.find((s) => s.id === resolvedDefaultSubjectId)
    : undefined;
  const initialLocationId =
    defaultPlaceId ||
    existingEvent?.placeId ||
    (initialSubject?.kind === 'place'
      ? initialSubject.id
      : initialSubject?.parentPlaceId ?? '');
  const initialLocation = initialLocationId
    ? data.subjects.find((s) => s.id === initialLocationId)
    : undefined;

  const [subjectId, setSubjectId] = useState(initialSubject?.id ?? resolvedDefaultSubjectId);
  const [subjectName, setSubjectName] = useState(
    initialSubject?.name ?? defaultSubjectName ?? existingEvent?.title ?? ''
  );
  const [title, setTitle] = useState(
    existingEvent?.title || defaultTitle || initialSubject?.name || defaultSubjectName || ''
  );
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(
    Boolean(existingEvent?.title || defaultTitle)
  );
  const [date, setDate] = useState(
    (existingEvent ? getEventCalendarDate(existingEvent) : '') || getTodayLocalDate()
  );
  const [time, setTime] = useState('');
  const [placeId, setPlaceId] = useState(initialLocationId);
  const [placeName, setPlaceName] = useState(initialLocation?.name ?? '');
  const [notes, setNotes] = useState(existingEvent?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(
    existingEvent?.tagIds ?? initialSubject?.tagIds ?? []
  );
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([]);

  const [kariDraft, setKariDraft] = useState<MemberReviewDraft>({ rating: undefined, text: '' });
  const [emiDraft, setEmiDraft] = useState<MemberReviewDraft>({ rating: undefined, text: '' });

  const [showMore, setShowMore] = useState<boolean>(Boolean(defaultPlaceId && !existingEvent));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Tracks completed writes so retries after a partial failure never duplicate records.
  const progressRef = useRef<OutingSaveProgress>({
    eventId: existingEvent?.id,
    uploadedPhotoIndexes: [],
    savedReviews: {},
  });

  const selectedSubject = subjectId
    ? data.subjects.find((s) => s.id === subjectId)
    : undefined;
  const selectedIsMovie = Boolean(
    selectedSubject && isMovieSubject(selectedSubject, getSubjectReviewBucket)
  );

  const handleSubjectChange = (next: { subjectId: string; subjectName: string }) => {
    setSubjectId(next.subjectId);
    setSubjectName(next.subjectName);

    if (!titleManuallyEdited && !existingEvent) {
      setTitle(next.subjectName);
    }

    if (next.subjectId) {
      const matched = data.subjects.find((s) => s.id === next.subjectId);
      if (matched) {
        if (matched.kind === 'place') {
          setPlaceId(matched.id);
          setPlaceName(matched.name);
        } else if (matched.parentPlaceId) {
          const parent = data.subjects.find((s) => s.id === matched.parentPlaceId);
          if (parent) {
            setPlaceId(parent.id);
            setPlaceName(parent.name);
          }
        }
      }
    }
  };

  const kariHasReview = hasMemberReviewContent(kariDraft);
  const emiHasReview = hasMemberReviewContent(emiDraft);
  const pendingReviewCount = (kariHasReview ? 1 : 0) + (emiHasReview ? 1 : 0);

  const submit = async () => {
    if (saving) return;
    setError(null);

    const finalTitle = resolveOutingTitle(title, subjectName);
    if (!existingEvent && !finalTitle) {
      setError('Add a title or pick an item.');
      return;
    }
    if (!date) {
      setError('Pick a date.');
      return;
    }
    if (existingEvent && pendingReviewCount === 0 && pendingPhotos.length === 0) {
      setError('Add at least one rating, note, or photo.');
      return;
    }

    const cleanTime = time.trim();
    const startsAt = cleanTime ? getEditedEventStartsAt(date, cleanTime) : undefined;
    if (cleanTime && !startsAt) {
      setShowMore(true);
      setError('Choose a valid date and time.');
      return;
    }

    const effectiveReviewSubjectName = subjectName.trim() || finalTitle;

    setSaving(true);
    try {
      // 1. If the selected item was on Watchlist / Want to try, mark it tried/watched.
      if (
        selectedSubject &&
        selectedSubject.tryStatus === 'want_to_try' &&
        progressRef.current.markedTriedSubjectId !== selectedSubject.id
      ) {
        const updated = await updateSubject(selectedSubject.id, { tryStatus: 'tried' });
        if (!updated) {
          setError('Could not update status. Try again.');
          return;
        }
        progressRef.current.markedTriedSubjectId = selectedSubject.id;
      }

      // 2. Create the completed event once (or reuse existingEvent / retry eventId).
      let eventId = progressRef.current.eventId;
      if (!eventId) {
        const createdEvent = await createEvent({
          title: finalTitle,
          status: 'done',
          date,
          startsAt,
          placeId: placeId || undefined,
          notes: notes.trim() || undefined,
          tagIds,
        });
        if (!createdEvent) {
          setError('Could not save this memory. Check your connection and try again.');
          return;
        }
        eventId = createdEvent.id;
        progressRef.current.eventId = eventId;
      }

      // 3. Upload any queued photos once per file index.
      for (let i = 0; i < pendingPhotos.length; i += 1) {
        if (progressRef.current.uploadedPhotoIndexes.includes(i)) continue;
        const uploadRes = await addEntityPhoto('event', eventId, pendingPhotos[i]);
        if (!uploadRes.ok) {
          setError(
            uploadRes.error ||
              'Memory saved, but a photo failed to upload. Click Save to retry.'
          );
          return;
        }
        progressRef.current.uploadedPhotoIndexes.push(i);
      }

      // 4. Create 0, 1, or 2 separately attributed reviews linked to this event.
      const reviewInputs = buildOutingReviewInputs({
        kari: kariDraft,
        emi: emiDraft,
        date,
        eventId,
        subjectId: subjectId || undefined,
        subjectName: effectiveReviewSubjectName,
        tagIds,
      });

      for (const reviewInput of reviewInputs) {
        if (progressRef.current.savedReviews[reviewInput.authorId]) continue;
        const createdReview = await createReview(reviewInput);
        if (!createdReview) {
          setError(
            `Saved, but ${profiles[reviewInput.authorId].name}'s review failed. Click Save to retry without duplicating.`
          );
          return;
        }
        progressRef.current.savedReviews[reviewInput.authorId] = createdReview.id;
      }

      progressRef.current = { uploadedPhotoIndexes: [], savedReviews: {} };
      onClose();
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
      <SubjectCombobox
        id="outing-subject"
        label={existingEvent ? 'What are you reviewing?' : 'Movie, place, dish, or activity'}
        placeholder="Search saved items or type a new one..."
        valueId={subjectId}
        valueName={subjectName}
        defaultCreateKind="movie"
        allowFreeText
        autoFocus={!defaultSubjectId && !existingEvent}
        onChange={handleSubjectChange}
      />

      {selectedIsMovie && selectedSubject && (
        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface-tint/50 px-2.5 py-2">
          <MoviePoster posterPath={selectedSubject.posterPath} title={selectedSubject.name} size="xs" />
          <div className="min-w-0 flex-1">
            <div className="text-[0.84rem] font-semibold text-ink truncate">
              {formatTitleWithYear(selectedSubject.name, selectedSubject.releaseYear)}
            </div>
            <div className="text-[0.74rem] text-ink-muted">
              {selectedSubject.tryStatus === 'want_to_try'
                ? 'Marks as watched when saved'
                : 'Logs a new watch'}
            </div>
          </div>
        </div>
      )}

      {!existingEvent && (
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="outing-title">Title *</label>
            <input
              id="outing-title"
              className="input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleManuallyEdited(true);
              }}
              placeholder="e.g. Friday movie night, Taco run..."
              required
            />
          </div>

          <DateFieldWithQuickPicks
            id="outing-date"
            label="Date *"
            value={date}
            onChange={setDate}
            required
            presetMode="past"
          />
        </div>
      )}

      {/* Side-by-side Kari & Emi optional reviews */}
      <div className="field">
        <label>Reviews (optional)</label>
        <div className="grid grid-cols-2 gap-2.5 max-[560px]:grid-cols-1">
          {(
            [
              { id: 'kari' as const, draft: kariDraft, setDraft: setKariDraft, active: kariHasReview },
              { id: 'emi' as const, draft: emiDraft, setDraft: setEmiDraft, active: emiHasReview },
            ] as const
          ).map(({ id, draft, setDraft, active }) => (
            <div
              key={id}
              className={`rounded-xl border p-2.5 flex flex-col gap-2 transition-colors ${
                active
                  ? 'border-blue-border bg-surface-tint/60'
                  : 'border-border bg-surface-tint/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className={`sbs-avatar-dot ${id}`} aria-hidden="true">
                    {profiles[id].name.charAt(0).toUpperCase()}
                  </span>
                  <span className="text-[0.84rem] font-semibold text-ink">
                    {profiles[id].name}
                  </span>
                </div>
                <span className="text-[0.7rem] text-ink-muted">
                  {active ? 'Included' : 'Optional'}
                </span>
              </div>

              <HalfStarPicker
                value={draft.rating}
                onChange={(nextRating) => setDraft((prev) => ({ ...prev, rating: nextRating }))}
              />

              <textarea
                rows={2}
                className="textarea !min-h-[58px] text-[0.83rem]"
                value={draft.text}
                onChange={(e) => setDraft((prev) => ({ ...prev, text: e.target.value }))}
                placeholder={`${profiles[id].name}'s note...`}
                aria-label={`${profiles[id].name}'s review note`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Photos on creation */}
      <div className="field">
        <label>Photos (optional)</label>
        <PendingPhotoPicker files={pendingPhotos} onChange={setPendingPhotos} disabled={saving} />
      </div>

      {!existingEvent && (
        <>
          <div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ paddingLeft: 4 }}
              onClick={() => setShowMore((prev) => !prev)}
              aria-expanded={showMore}
            >
              {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {showMore ? 'Hide details' : 'Location, time, notes & tags'}
            </button>
          </div>

          {showMore && (
            <>
              <div className="form-row-2">
                <SubjectCombobox
                  id="outing-place"
                  label="Place (optional)"
                  placeholder="Search or add a place..."
                  valueId={placeId}
                  valueName={placeName}
                  filterKind="place"
                  defaultCreateKind="place"
                  onChange={(next) => {
                    setPlaceId(next.subjectId);
                    setPlaceName(next.subjectName);
                  }}
                />

                <div className="field">
                  <label htmlFor="outing-time">Time (optional)</label>
                  <input
                    id="outing-time"
                    type="time"
                    className="input"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="outing-notes">Notes (optional)</label>
                <textarea
                  id="outing-notes"
                  className="textarea"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any details worth remembering..."
                />
              </div>

              <TagsPickerField tagIds={tagIds} onChange={setTagIds} />
            </>
          )}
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
            {saving
              ? 'Saving...'
              : existingEvent
                ? pendingReviewCount === 2
                  ? 'Save 2 reviews'
                  : pendingReviewCount === 1
                    ? 'Save review'
                    : 'Save'
                : pendingReviewCount === 2
                  ? 'Save memory + 2 reviews'
                  : pendingReviewCount === 1
                    ? 'Save memory + review'
                    : 'Save memory'}
          </button>
        </div>
      </div>
    </form>
  );
};
