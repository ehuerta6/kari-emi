import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useStore } from '../../data/store';
import { extractEarliestPhotoDate } from '../../lib/exif';
import { MAX_ENTITY_PHOTOS, validatePhotoFile } from '../../lib/storage';
import { findExactSubjectMatches, normalizeSubjectMatchKey } from '../../utils/reviewLinking';
import type { EventRecord } from '../../types/domain';
import { getEditedEventStartsAt, getEventCalendarDate, getTodayLocalDate } from '../../utils/dates';
import {
  buildOutingReviewInputs,
  hasMemberReviewContent,
  inferEventReviewContext,
  resolveOutingTitle,
  type OutingItemInput,
  type OutingSaveInput,
} from '../../utils/outingFlow';
import { OutingItemFields, emptyOutingItem, type OutingItemDraft } from './OutingItemFields';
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
  defaultFiles?: File[];
  onClose: () => void;
  onSavingChange: (saving: boolean) => void;
}

export const OutingLogForm: React.FC<OutingLogFormProps> = ({
  existingEvent,
  defaultSubjectId,
  defaultSubjectName,
  defaultPlaceId,
  defaultTitle = '',
  defaultDate,
  defaultFiles,
  onClose,
  onSavingChange,
}) => {
  const { data, currentUserId, saveOuting, addEntityPhoto } = useStore();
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

  const [items, setItems] = useState<OutingItemDraft[]>(() => [{
    ...emptyOutingItem('primary'),
    subjectId: initialSubject?.id ?? '',
    subjectName: initialSubject?.name ?? defaultSubjectName ?? context?.defaultSubjectName ?? '',
  }]);
  const { subjectId, subjectName, draft: draftSubject } = items[0];
  const addItemRef = useRef<HTMLButtonElement>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [date, setDate] = useState(
    (existingEvent ? getEventCalendarDate(existingEvent) : '') || defaultDate || getTodayLocalDate()
  );
  const [dateManuallyEdited, setDateManuallyEdited] = useState(Boolean(existingEvent || defaultDate));
  const [autoDatedFromPhoto, setAutoDatedFromPhoto] = useState(false);
  const [time, setTime] = useState('');
  const [chosenPlace, setChosenPlace] = useState<{ subjectId: string; subjectName: string }>();
  const [notes, setNotes] = useState('');
  const [tagIds, setTagIds] = useState(existingEvent?.tagIds ?? initialSubject?.tagIds ?? []);
  const [photos, setPhotos] = useState<File[]>(() => defaultFiles?.slice(0, MAX_ENTITY_PHOTOS) ?? []);
  const [photoEventId, setPhotoEventId] = useState<string>();
  const [showMore, setShowMore] = useState(Boolean(defaultPlaceId && !existingEvent));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [unconfirmedSave, setUnconfirmedSave] = useState<OutingSaveInput>();
  const savingRef = useRef(false);
  const retryButtonRef = useRef<HTMLButtonElement>(null);

  const catalogSubject = subjectMap.get(subjectId);
  const inheritedPlaceId = existingEvent?.placeId || defaultPlaceId ||
    (catalogSubject?.kind === 'place' ? catalogSubject.id : catalogSubject?.parentPlaceId);
  const placeId = chosenPlace?.subjectId ?? inheritedPlaceId ?? '';
  const newPlace = draftSubject?.kind === 'place' ? draftSubject : undefined;
  const suggestedPlaceId = chosenPlace || existingEvent ? placeId : newPlace?.id ?? placeId;
  const placeName = chosenPlace?.subjectName ?? newPlace?.name ?? subjectMap.get(placeId)?.name ?? '';
  const currentEvent = existingEvent && data.events.find((event) => event.id === existingEvent.id);
  const availablePhotoSlots = MAX_ENTITY_PHOTOS - (currentEvent?.photos?.length ?? 0);

  useEffect(() => {
    if (!saving && (unconfirmedSave || photoEventId)) retryButtonRef.current?.focus();
  }, [saving, unconfirmedSave, photoEventId]);

  const addItem = () => {
    const next = emptyOutingItem(crypto.randomUUID());
    setItems([...items, next]);
    requestAnimationFrame(() => document.getElementById('outing-subject-' + next.key)?.focus());
  };

  const changeItem = (next: OutingItemDraft) => {
    setItems(items.map((item) => {
      if (item.key === next.key) return next;
      if (next.key === 'primary' && newPlace && next.draft?.id !== newPlace.id && item.parentPlaceId === newPlace.id) {
        return { ...item, parentPlaceId: '' };
      }
      return item;
    }));
    setError(undefined);
  };

  const applyExifDateFromFiles = useCallback(
    async (files: File[]) => {
      if (dateManuallyEdited || existingEvent || files.length === 0) return;
      const extracted = await extractEarliestPhotoDate(files);
      if (extracted?.date) {
        setDate((current) => {
          if (extracted.date !== current) {
            setAutoDatedFromPhoto(true);
            return extracted.date;
          }
          return current;
        });
      }
    },
    [dateManuallyEdited, existingEvent]
  );

  const handlePhotoSelection = useCallback(
    (nextFiles: File[]) => {
      setPhotos(nextFiles);
      void applyExifDateFromFiles(nextFiles);
    },
    [applyExifDateFromFiles]
  );

  useEffect(() => {
    if (defaultFiles && defaultFiles.length > 0 && !defaultDate && !existingEvent) {
      void applyExifDateFromFiles(defaultFiles);
    }
  }, [applyExifDateFromFiles, defaultDate, defaultFiles, existingEvent]);

  const handleFormPaste = (event: React.ClipboardEvent<HTMLFormElement>) => {
    if (availablePhotoSlots <= 0) return;
    const itemsList = event.clipboardData?.items;
    if (!itemsList) return;
    const pastedImages: File[] = [];
    for (const item of Array.from(itemsList)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }
    if (pastedImages.length === 0) return;
    event.preventDefault();
    const merged = [...photos, ...pastedImages].slice(0, availablePhotoSlots);
    handlePhotoSelection(merged);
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
    if (chosenPlace?.subjectName.trim() && !chosenPlace.subjectId) {
      setShowMore(true);
      setError('Choose a saved place, add it, or clear the place field.');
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
    const payload: OutingItemInput[] = [];
    const seenIds = new Set<string>();
    const seenDrafts = new Set<string>();
    for (const [index, item] of items.entries()) {
      const parentPlaceId = item.draft?.kind === 'menu_item'
        ? (item.parentPlaceId ?? suggestedPlaceId) || undefined
        : undefined;
      const subject = item.draft ? { ...item.draft, parentPlaceId } : undefined;
      const id = subject?.id ?? (item.subjectId || undefined);
      const hasReview = Object.values(item.reviews).some(hasMemberReviewContent);
      if (index > 0 && !id) {
        setError(`Item ${index + 1} needs a saved item. Choose one or create a new one.`);
        return;
      }
      if (!index && existingEvent && !hasReview && !subject &&
          (!id || id === existingEvent.subjectId || existingEvent.itemIds?.includes(id) ||
            (id === initialSubject?.id && !defaultSubjectId))) {
        if (!id && item.subjectName.trim() && item.subjectName !== (defaultSubjectName ?? context?.defaultSubjectName)) {
          setError('Choose a saved item, create one, or add a review for this name.');
          return;
        }
        continue;
      }
      if (id && seenIds.has(id)) {
        setError(`“${item.subjectName}” is already here. Add both reviews under one item.`);
        return;
      }
      if (id) seenIds.add(id);
      if (subject) {
        const key = JSON.stringify([subject.kind, normalizeSubjectMatchKey(subject.name), parentPlaceId]);
        const match = findExactSubjectMatches(data.subjects, subject.name, subject.kind)
          .some((saved) => saved.parentPlaceId === parentPlaceId);
        if (match || seenDrafts.has(key)) {
          setError(match ? `“${subject.name}” already exists. Pick the saved item or change the place.`
            : `“${subject.name}” is already in this memory.`);
          return;
        }
        seenDrafts.add(key);
      }
      payload.push({
        subject, subjectId: id,
        reviews: buildOutingReviewInputs({
          ...item.reviews, date, eventId, subjectId: id, tagIds,
          subjectName: item.subjectName.trim() || finalTitle || existingEvent?.title || '',
        }).map((review) => ({ ...review, id: 'rev-' + crypto.randomUUID() })),
      });
    }
    if (existingEvent && !payload.length && !photos.length) {
      setError('Add an item, rating, note, or photo.');
      return;
    }
    const [primary, ...extraItems] = payload;
    return {
      eventId,
      ...primary,
      reviews: primary?.reviews ?? [],
      extraItems,
      event: existingEvent ? undefined : {
        title: finalTitle,
        date,
        startsAt,
        placeId: suggestedPlaceId || undefined,
        subjectId: primary?.subjectId,
        subjectName: subjectName.trim() || undefined,
        notes: notes.trim() || undefined,
        tagIds,
      },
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
      if (input && (input.event || input.subjectId || input.reviews.length > 0)) {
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

  const saveLabel = existingEvent ? 'Save changes' : 'Save memory';

  return (
    <form
      className="form-grid"
      onSubmit={handleSubmit}
      onPaste={handleFormPaste}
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
        {availablePhotoSlots > 0 && !existingEvent && (
          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <label>Photos (optional)</label>
              {autoDatedFromPhoto && (
                <span className="text-[0.72rem] font-medium text-blue">
                  Date matched from photo
                </span>
              )}
            </div>
            <PendingPhotoPicker
              files={photos}
              onChange={handlePhotoSelection}
              maxFiles={availablePhotoSlots}
            />
          </div>
        )}

        {!existingEvent && (
          <DateFieldWithQuickPicks
            id="outing-date"
            label="Date *"
            value={date}
            onChange={(nextDate) => {
              setDate(nextDate);
              setDateManuallyEdited(true);
              setAutoDatedFromPhoto(false);
            }}
            presetMode="past"
          />
        )}

        {items.map((item, index) => (
          <OutingItemFields key={item.key}
            item={item} index={index} existingEvent={Boolean(existingEvent)}
            placeId={suggestedPlaceId} newPlace={newPlace} subjectMap={subjectMap}
            onChange={changeItem}
            onRemove={index ? () => {
              setItems(items.filter((other) => other.key !== item.key));
              setError(undefined);
              addItemRef.current?.focus();
            } : undefined}
          />
        ))}
        <div>
          <button type="button" ref={addItemRef} className="btn btn-secondary btn-sm" onClick={addItem}>
            <Plus size={14} aria-hidden="true" /> Add another item
          </button>
        </div>

        {availablePhotoSlots > 0 && existingEvent && (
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
                    valueId={suggestedPlaceId}
                    valueName={placeName}
                    explicitSelection
                    draftSelected={Boolean(newPlace && !chosenPlace)}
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
