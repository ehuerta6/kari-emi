import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import { MAX_ENTITY_PHOTOS, validatePhotoFile } from '../../lib/storage';
import { formatTitleWithYear } from '../../lib/tmdb';
import type { EventRecord, MemberId } from '../../types/domain';
import { getEditedEventStartsAt, getEventCalendarDate, getTodayLocalDate } from '../../utils/dates';
import {
  buildOutingReviewInputs,
  hasMemberReviewContent,
  inferEventReviewContext,
  resolveOutingTitle,
  type MemberReviewDraft,
  type OutingSaveInput,
  type OutingSubjectDraft,
} from '../../utils/outingFlow';
import { isMovieSubject } from '../../utils/subjects';
import { HalfStarPicker } from '../HalfStarRating';
import { MemberAvatar } from '../MemberAvatar';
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
  defaultDate?: string;
  onClose: () => void;
  onSavingChange: (saving: boolean) => void;
}

const reviewAuthors: MemberId[] = ['kari', 'emi'];

export const OutingLogForm: React.FC<OutingLogFormProps> = ({
  existingEvent,
  defaultSubjectId,
  defaultSubjectName,
  defaultPlaceId,
  defaultTitle = '',
  defaultDate,
  onClose,
  onSavingChange,
}) => {
  const { data, profiles, currentUserId, getSubjectReviewBucket, saveOuting, addEntityPhoto } = useStore();
  const subjectMap = new Map(data.subjects.map((subject) => [subject.id, subject]));
  const context = existingEvent
    ? inferEventReviewContext(
        existingEvent,
        data.reviews.filter((review) => review.eventId === existingEvent.id),
        subjectMap,
        currentUserId
      )
    : undefined;
  const initialId = defaultSubjectId || (defaultSubjectName ? undefined : context?.defaultSubjectId);
  const initialSubject = initialId ? subjectMap.get(initialId) : undefined;

  const [subjectId, setSubjectId] = useState(initialSubject?.id ?? '');
  const [subjectName, setSubjectName] = useState(
    initialSubject?.name ?? defaultSubjectName ?? context?.defaultSubjectName ?? ''
  );
  const [draftSubject, setDraftSubject] = useState<OutingSubjectDraft>();
  const [title, setTitle] = useState(defaultTitle);
  const [date, setDate] = useState(
    (existingEvent ? getEventCalendarDate(existingEvent) : '') || defaultDate || getTodayLocalDate()
  );
  const [time, setTime] = useState('');
  const [chosenPlace, setChosenPlace] = useState<{ subjectId: string; subjectName: string }>();
  const [notes, setNotes] = useState('');
  const [tagIds, setTagIds] = useState(existingEvent?.tagIds ?? initialSubject?.tagIds ?? []);
  const [reviews, setReviews] = useState<Record<MemberId, MemberReviewDraft>>({
    kari: { text: '' },
    emi: { text: '' },
  });

  const [photos, setPhotos] = useState<File[]>([]);
  const [photoEventId, setPhotoEventId] = useState<string>();
  const [showMore, setShowMore] = useState(Boolean(defaultPlaceId && !existingEvent));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [unconfirmedSave, setUnconfirmedSave] = useState<OutingSaveInput>();
  const savingRef = useRef(false);
  const retryButtonRef = useRef<HTMLButtonElement>(null);

  const catalogSubject = subjectMap.get(subjectId);
  const selectedSubject = draftSubject ?? catalogSubject;
  const isMovie = Boolean(selectedSubject && isMovieSubject(selectedSubject, getSubjectReviewBucket));
  const inheritedPlaceId = existingEvent?.placeId || defaultPlaceId ||
    (catalogSubject?.kind === 'place' ? catalogSubject.id : catalogSubject?.parentPlaceId);
  const placeId = chosenPlace?.subjectId ?? inheritedPlaceId ?? '';
  const placeName = chosenPlace?.subjectName ?? subjectMap.get(placeId)?.name ?? '';
  const reviewCount = reviewAuthors.filter((id) => hasMemberReviewContent(reviews[id])).length;
  const currentEvent = existingEvent && data.events.find((event) => event.id === existingEvent.id);
  const availablePhotoSlots = MAX_ENTITY_PHOTOS - (currentEvent?.photos?.length ?? 0);

  useEffect(() => {
    if (!saving && (unconfirmedSave || photoEventId)) retryButtonRef.current?.focus();
  }, [saving, unconfirmedSave, photoEventId]);

  const changeSubject = (next: { subjectId: string; subjectName: string }) => {
    setDraftSubject(undefined);
    setSubjectId(next.subjectId);
    setSubjectName(next.subjectName);
  };

  const stageSubject = (next: OutingSubjectDraft) => {
    setDraftSubject(next);
    setSubjectId('');
    setSubjectName(next.name);
  };

  const makeInput = (): OutingSaveInput | undefined => {
    const finalTitle = resolveOutingTitle(title, subjectName);
    if (!existingEvent && !finalTitle) {
      setError('Pick an item or give this memory a name.');
      return;
    }
    if (!date) {
      setError('Pick a date.');
      return;
    }
    if (existingEvent && reviewCount === 0 && photos.length === 0) {
      setError('Add a rating, note, or photo.');
      return;
    }

    const cleanTime = time.trim();
    const startsAt = cleanTime ? getEditedEventStartsAt(date, cleanTime) : undefined;
    if (cleanTime && !startsAt) {
      setShowMore(true);
      setError('Choose a valid date and time.');
      return;
    }
    for (const file of photos) {
      const photoError = validatePhotoFile(file);
      if (photoError) {
        setError(photoError);
        return;
      }
    }

    const eventId = existingEvent?.id ?? ('evt-' + crypto.randomUUID());
    const subject = draftSubject ? {
      ...draftSubject,
      id: 'sub-' + crypto.randomUUID(),
      parentPlaceId: draftSubject.kind === 'menu_item' ? placeId || undefined : undefined,
    } : undefined;
    const effectiveSubjectId = subject?.id ?? (subjectId || undefined);
    return {
      eventId,
      subject,
      event: existingEvent ? undefined : {
        title: finalTitle,
        date,
        startsAt,
        placeId: chosenPlace ? placeId || undefined : subject?.kind === 'place' ? subject.id : placeId || undefined,
        subjectId: effectiveSubjectId,
        subjectName: subjectName.trim() || undefined,
        notes: notes.trim() || undefined,
        tagIds,
      },
      reviews: buildOutingReviewInputs({
        ...reviews,
        date,
        eventId,
        subjectId: effectiveSubjectId,
        subjectName: subjectName.trim() || finalTitle || existingEvent?.title || '',
        tagIds,
      }).map((review) => ({ ...review, id: 'rev-' + crypto.randomUUID() })),
    };
  };

  const submit = async () => {
    if (savingRef.current) return;
    setError(undefined);
    const input = unconfirmedSave ?? (photoEventId ? undefined : makeInput());
    const pendingEventId = photoEventId ?? input?.eventId;
    if (!pendingEventId) return;

    savingRef.current = true;
    setSaving(true);
    onSavingChange(true);
    try {
      if (input && (input.event || input.reviews.length > 0)) {
        const result = await saveOuting(input);
        if (result === 'unknown') {
          setUnconfirmedSave(input);
          setError('We couldn’t confirm the save. Retry to finish saving.');
          return;
        }
        if (result === 'rejected') {
          setUnconfirmedSave(undefined);
          setError('Could not save. Check the details and try again.');
          return;
        }
      }
      setUnconfirmedSave(undefined);

      for (const [index, file] of photos.entries()) {
        const response = await addEntityPhoto('event', pendingEventId, file);
        if (!response.ok) {
          setPhotoEventId(pendingEventId);
          setPhotos(photos.slice(index));
          setError(response.error ?? 'Could not upload the remaining photos.');
          return;
        }
      }
      onClose();
    } finally {
      savingRef.current = false;
      setSaving(false);
      onSavingChange(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submit();
  };

  if (photoEventId) {
    return (
      <form className="form-grid" onSubmit={handleSubmit}>
        <p className="m-0" role="status">Your memory is saved. You can retry or skip the remaining photos.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>
            Done
          </button>
          <button ref={retryButtonRef} type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Uploading…' : 'Retry photos'}
          </button>
        </div>
      </form>
    );
  }

  const saveLabel = existingEvent ? 'Save reviews' : 'Save memory';

  return (
    <form
      className="form-grid"
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        if (!event.defaultPrevented && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
          event.preventDefault();
          void submit();
        }
      }}
    >
      <fieldset
        className="form-grid m-0 min-w-0 border-0 p-0"
        disabled={saving || Boolean(unconfirmedSave)}
        inert={saving || Boolean(unconfirmedSave)}
      >
        <SubjectCombobox
          id="outing-subject"
          label={existingEvent ? 'What are you reviewing?' : 'What did you do?'}
          placeholder="Search a saved item or type a name..."
          valueId={subjectId}
          valueName={subjectName}
          defaultCreateKind="movie"
          allowFreeText
          draftSelected={Boolean(draftSubject)}
          onDraftSubject={stageSubject}
          autoFocus
          onChange={changeSubject}
        />

        {isMovie && selectedSubject && (
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface-tint/50 px-2.5 py-2">
            <MoviePoster posterPath={selectedSubject.posterPath} title={selectedSubject.name} size="xs" />
            <div className="min-w-0 flex-1">
              <div className="text-[0.84rem] font-semibold text-ink truncate">
                {formatTitleWithYear(selectedSubject.name, selectedSubject.releaseYear)}
              </div>
              {!existingEvent && catalogSubject?.tryStatus === 'want_to_try' && (
                <div className="text-[0.74rem] text-ink-muted">Marks as watched when saved</div>
              )}
            </div>
          </div>
        )}

        {!existingEvent && (
          <DateFieldWithQuickPicks id="outing-date" label="Date *" value={date} onChange={setDate} presetMode="past" />
        )}

        <fieldset className="field m-0 min-w-0 border-0 p-0">
          <legend className="mb-1 text-[0.82rem] font-semibold">Reviews (optional)</legend>
          <div className="grid grid-cols-2 gap-2.5 max-[560px]:grid-cols-1">
            {reviewAuthors.map((id) => (
              <div
                key={id}
                role="group"
                aria-label={profiles[id].name + "'s review"}
                className="min-w-0 rounded-xl border border-border bg-surface-tint/30 p-2.5 flex flex-col gap-2"
              >
                <span className="inline-flex items-center gap-1.5 text-[0.84rem] font-semibold text-ink">
                  <MemberAvatar profile={profiles[id]} size="xs" />
                  <span>{profiles[id].name}</span>
                </span>
                <HalfStarPicker
                  value={reviews[id].rating}
                  onChange={(rating) => setReviews((previous) => ({
                    ...previous, [id]: { ...previous[id], rating },
                  }))}
                />
                <textarea
                  rows={2}
                  className="textarea !min-h-[58px] text-[0.83rem]"
                  value={reviews[id].text}
                  onChange={(event) => {
                    const text = event.target.value;
                    setReviews((previous) => ({ ...previous, [id]: { ...previous[id], text } }));
                  }}
                  placeholder={`${profiles[id].name}'s thoughts (optional)...`}
                  aria-label={profiles[id].name + "'s review note"}
                />
              </div>
            ))}
          </div>
        </fieldset>

        {availablePhotoSlots > 0 && (
          <div className="field">
            <label>Photos (optional)</label>
            <PendingPhotoPicker files={photos} onChange={setPhotos} maxFiles={availablePhotoSlots} />
          </div>
        )}

        {!existingEvent && (
          <>
            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowMore((previous) => !previous)}
                aria-expanded={showMore}
              >
                {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {showMore ? 'Hide details' : 'Location and more details'}
              </button>
            </div>
            {showMore && (
              <>
                <div className="field">
                  <label htmlFor="outing-title">Memory title (optional)</label>
                  <input
                    id="outing-title"
                    className="input"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={subjectName || 'e.g. Friday movie night'}
                  />
                </div>
                <div className="form-row-2">
                  <SubjectCombobox
                    id="outing-place"
                    label="Place (optional)"
                    placeholder="Search or add a place..."
                    valueId={placeId}
                    valueName={placeName}
                    filterKind="place"
                    defaultCreateKind="place"
                    onChange={setChosenPlace}
                  />
                  <div className="field">
                    <label htmlFor="outing-time">Time (optional)</label>
                    <input id="outing-time" type="time" className="input" value={time}
                      onChange={(event) => setTime(event.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="outing-notes">Notes (optional)</label>
                  <textarea id="outing-notes" className="textarea" value={notes}
                    onChange={(event) => setNotes(event.target.value)} />
                </div>
                <TagsPickerField tagIds={tagIds} onChange={setTagIds} />
              </>
            )}
          </>
        )}
      </fieldset>

      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-footer">
        <span className="modal-shortcut-hint" aria-hidden="true">⌘/Ctrl + Enter to save</span>
        <div className="flex gap-2.5">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {unconfirmedSave ? 'Close' : 'Cancel'}
          </button>
          <button ref={retryButtonRef} type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : unconfirmedSave ? 'Retry save' : saveLabel}
          </button>
        </div>
      </div>
    </form>
  );
};
