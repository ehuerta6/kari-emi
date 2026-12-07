import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import type { MemberId, ReviewRecord } from '../../types/domain';
import { formatEventDateTime, getTodayLocalDate } from '../../utils/dates';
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
  onClose: () => void;
}

export const ReviewForm: React.FC<ReviewFormProps> = ({
  existing,
  defaultAuthorId,
  defaultSubjectId = '',
  defaultSubjectName,
  defaultEventId = '',
  onClose,
}) => {
  const { data, profiles, currentUserId, createReview, updateReview } = useStore();

  const defaultSubject = defaultSubjectId
    ? data.subjects.find((s) => s.id === defaultSubjectId)
    : undefined;

  const [authorId, setAuthorId] = useState<MemberId>(
    existing?.authorId ?? defaultAuthorId ?? currentUserId ?? 'kari'
  );
  const [date, setDate] = useState(existing?.date ?? getTodayLocalDate());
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
        <label htmlFor="rev-author">Author *</label>
        <select
          id="rev-author"
          className="select"
          value={authorId}
          onChange={(e) => setAuthorId(e.target.value as MemberId)}
        >
          <option value="kari">{profiles.kari.name}</option>
          <option value="emi">{profiles.emi.name}</option>
        </select>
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
        onChange={(next) => {
          setSubjectId(next.subjectId);
          setSubjectName(next.subjectName);
        }}
      />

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

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore ? 'Hide details' : 'More details (date, linked event, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          <DateFieldWithQuickPicks id="rev-date" value={date} onChange={setDate} />

          <div className="field">
            <label htmlFor="rev-event">Link to an event (optional)</label>
            <select
              id="rev-event"
              className="select"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
            >
              <option value="">No linked event</option>
              {data.events.map((ev) => (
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
            {existing ? 'Save changes' : 'Save review'}
          </button>
        </div>
      </div>
    </form>
  );
};
