import React, { useState } from 'react';
import { useStore } from '../../data/store';
import {
  SUBJECT_KIND_LABELS,
  type MemberId,
  type ReviewRecord,
} from '../../types/domain';
import { formatEventDateTime, getTodayLocalDate } from '../../utils/dates';
import { HalfStarPicker } from '../HalfStarRating';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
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
        submit();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      }}
    >
      <div className="form-row-2">
        <div className="field">
          <label htmlFor="rev-author">Author</label>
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
        <DateFieldWithQuickPicks id="rev-date" value={date} onChange={setDate} />
      </div>

      <div className="field">
        <label htmlFor="rev-subject-select">Link to a saved place or thing (optional)</label>
        <select
          id="rev-subject-select"
          className="select"
          value={subjectId}
          onChange={(e) => {
            const nextId = e.target.value;
            setSubjectId(nextId);
            const found = data.subjects.find((s) => s.id === nextId);
            if (found) setSubjectName(found.name);
          }}
        >
          <option value="">None (just type a name)</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({SUBJECT_KIND_LABELS[s.kind]})
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="rev-subject-name">What are you reviewing? (required)</label>
        <input
          id="rev-subject-name"
          className="input"
          value={subjectName}
          onChange={(e) => setSubjectName(e.target.value)}
          placeholder="e.g. Crunchwrap Supreme, Past Lives..."
          required
          data-autofocus
        />
        <span className="field-hint">
          Even if the reusable subject is deleted later, this name stays visible.
        </span>
      </div>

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

      <TagsPickerField
        tagIds={tagIds}
        onChange={setTagIds}
        existingAudit={
          existing ? { createdAt: existing.createdAt, createdBy: existing.createdBy } : undefined
        }
      />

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
            {existing ? 'Save changes' : 'Save card'}
          </button>
        </div>
      </div>
    </form>
  );
};
