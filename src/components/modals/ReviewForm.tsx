import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import { useStore } from '../../data/store';
import type { MemberId, ReviewRecord } from '../../types/domain';
import {
  formatCalendarDate,
  formatEventDateTime,
  getEventCalendarDate,
  getTodayLocalDate,
} from '../../utils/dates';
import {
  findDuplicateAuthorReview,
  resolveAutoReviewDate,
  sortEventsNewestFirst,
} from '../../utils/subjects';
import { HalfStarPicker } from '../HalfStarRating';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { SubjectCombobox } from './SubjectCombobox';
import { TagsPickerField } from './TagsPickerField';

interface ReviewFormProps {
  existing?: ReviewRecord;
  defaultAuthorId?: MemberId;
  defaultSubjectId?: string;
  defaultSubjectName?: string;
  defaultEventId?: string;
  onEditExisting?: (review: ReviewRecord) => void;
  onClose: () => void;
}

export const ReviewForm: React.FC<ReviewFormProps> = ({
  existing,
  defaultAuthorId,
  defaultSubjectId = '',
  defaultSubjectName,
  defaultEventId = '',
  onEditExisting,
  onClose,
}) => {
  const { data, profiles, currentUserId, createReview, updateReview } = useStore();

  const defaultSubject = defaultSubjectId
    ? data.subjects.find((s) => s.id === defaultSubjectId)
    : undefined;
  const defaultEvent = defaultEventId
    ? data.events.find((e) => e.id === defaultEventId)
    : undefined;

  const initialDate =
    existing?.date ??
    resolveAutoReviewDate({
      eventDate: defaultEvent ? getEventCalendarDate(defaultEvent) : undefined,
      subjectDate: defaultSubject?.date,
      fallbackDate: getTodayLocalDate(),
    });

  const [authorId, setAuthorId] = useState<MemberId>(
    existing?.authorId ?? defaultAuthorId ?? currentUserId ?? 'kari'
  );
  const [date, setDate] = useState(initialDate);
  const [dateManuallyEdited, setDateManuallyEdited] = useState(false);
  const [subjectId, setSubjectId] = useState(existing?.subjectId ?? defaultSubjectId);
  const [subjectName, setSubjectName] = useState(
    existing?.subjectName ?? defaultSubjectName ?? defaultSubject?.name ?? ''
  );
  const [eventId, setEventId] = useState(existing?.eventId ?? defaultEventId);
  const [rating, setRating] = useState<number | undefined>(existing?.rating);
  const [text, setText] = useState(existing?.text ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(existing && (existing.eventId || existing.tagIds.length > 0)) || Boolean(defaultEventId)
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const sortedEvents = useMemo(() => sortEventsNewestFirst(data.events), [data.events]);

  const duplicateReview = useMemo(() => {
    if (existing) return undefined;
    return findDuplicateAuthorReview(data.reviews, authorId, subjectId, subjectName);
  }, [existing, data.reviews, authorId, subjectId, subjectName]);

  const handleSubjectChange = (next: { subjectId: string; subjectName: string }) => {
    setSubjectId(next.subjectId);
    setSubjectName(next.subjectName);
    if (!existing && !dateManuallyEdited) {
      const matchedSubject = next.subjectId
        ? data.subjects.find((s) => s.id === next.subjectId)
        : undefined;
      const matchedEvent = eventId ? data.events.find((ev) => ev.id === eventId) : undefined;
      setDate(
        resolveAutoReviewDate({
          eventDate: matchedEvent ? getEventCalendarDate(matchedEvent) : undefined,
          subjectDate: matchedSubject?.date,
          fallbackDate: getTodayLocalDate(),
        })
      );
    }
  };

  const handleEventChange = (nextEventId: string) => {
    setEventId(nextEventId);
    if (!existing && !dateManuallyEdited) {
      const matchedEvent = nextEventId
        ? data.events.find((ev) => ev.id === nextEventId)
        : undefined;
      const matchedSubject = subjectId
        ? data.subjects.find((s) => s.id === subjectId)
        : undefined;
      setDate(
        resolveAutoReviewDate({
          eventDate: matchedEvent ? getEventCalendarDate(matchedEvent) : undefined,
          subjectDate: matchedSubject?.date,
          fallbackDate: getTodayLocalDate(),
        })
      );
    }
  };

  const handleManualDateChange = (nextDate: string) => {
    setDate(nextDate);
    setDateManuallyEdited(true);
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!date) {
      setError('Date is required.');
      return;
    }
    const finalSubjectName = subjectName.trim();
    if (!finalSubjectName) {
      setError('Name what you are reviewing (a place, menu item, movie, or anything else).');
      return;
    }
    const payload = {
      authorId,
      subjectName: finalSubjectName,
      subjectId: subjectId || undefined,
      eventId: eventId || undefined,
      rating,
      text: text.trim() || undefined,
      date,
      tagIds,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updateReview(existing.id, payload)
        : await createReview(payload);
      if (saved) onClose();
      else setError('Could not save this card. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const isCurrentUserAuthor = currentUserId === authorId;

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
      <div className="field">
        <label>Who is reviewing?</label>
        <div className="segmented w-fit" role="group" aria-label="Review author">
          {(['kari', 'emi'] as const).map((memberId) => (
            <button
              key={memberId}
              type="button"
              className={`segmented-btn ${authorId === memberId ? 'active' : ''}`}
              aria-pressed={authorId === memberId}
              onClick={() => setAuthorId(memberId)}
            >
              {profiles[memberId].name}
            </button>
          ))}
        </div>
      </div>

      <SubjectCombobox
        id="rev-subject"
        label="What are you reviewing? *"
        placeholder="Search, create, or type any place, dish, or movie..."
        valueId={subjectId}
        valueName={subjectName}
        defaultCreateKind="place"
        allowFreeText
        required
        autoFocus
        hint="Pick a saved place, movie, or menu item, create one inline, or just type any name."
        onChange={handleSubjectChange}
      />

      {duplicateReview && (
        <div
          className="rounded-[12px] border border-amber-300 bg-amber-50/90 px-3 py-2.5 text-[0.83rem] text-amber-950 flex flex-col gap-2"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <div>
              <p className="m-0 font-semibold">
                {isCurrentUserAuthor ? 'You' : profiles[authorId].name} already reviewed “
                {duplicateReview.subjectName}”
                {duplicateReview.rating !== undefined ? ` (${duplicateReview.rating}★` : ' ('}
                {duplicateReview.rating !== undefined ? ' · ' : ''}
                {formatCalendarDate(duplicateReview.date)}).
              </p>
              <p className="m-0 mt-0.5 text-[0.78rem] text-amber-900/85">
                You can edit that review instead, or still save a new one (for a rewatch or revisit).
              </p>
            </div>
          </div>
          {onEditExisting && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onEditExisting(duplicateReview)}
              >
                <Pencil size={12} />
                Edit existing review
              </button>
            </div>
          )}
        </div>
      )}

      <div className="field">
        <label>Rating (optional, half-star steps)</label>
        <HalfStarPicker value={rating} onChange={setRating} />
      </div>

      <div className="field">
        <label htmlFor="rev-text">Your thoughts (optional)</label>
        <textarea
          id="rev-text"
          className="textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What did you think? Worth ordering or watching again?"
        />
      </div>

      <DateFieldWithQuickPicks id="rev-date" value={date} onChange={handleManualDateChange} />

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore ? 'Hide details' : 'More details (linked event, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          <div className="field">
            <label htmlFor="rev-event">Link to an event (optional)</label>
            <select
              id="rev-event"
              className="select"
              value={eventId}
              onChange={(e) => handleEventChange(e.target.value)}
            >
              <option value="">No linked event</option>
              {sortedEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({formatEventDateTime(ev.date, ev.startsAt)})
                </option>
              ))}
            </select>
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
            {existing ? 'Save changes' : duplicateReview ? 'Save anyway' : 'Save review'}
          </button>
        </div>
      </div>
    </form>
  );
};
