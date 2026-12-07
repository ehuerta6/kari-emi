import React, { useState } from 'react';
import { useStore } from '../../data/store';
import type { EventRecord } from '../../types/domain';
import {
  getTodayLocalDate,
  instantToLocalTimeInput,
  getEditedEventStartsAt,
  getEventCalendarDate,
} from '../../utils/dates';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { TagsPickerField } from './TagsPickerField';

interface EventFormProps {
  existing?: EventRecord;
  defaultStatus?: 'pending' | 'done';
  defaultPlaceId?: string;
  defaultTitle?: string;
  onClose: () => void;
}

export const EventForm: React.FC<EventFormProps> = ({
  existing,
  defaultStatus = 'pending',
  defaultPlaceId = '',
  defaultTitle = '',
  onClose,
}) => {
  const { data, profiles, createEvent, updateEvent } = useStore();
  const [title, setTitle] = useState(existing?.title ?? defaultTitle);
  const [status, setStatus] = useState<'pending' | 'done'>(existing?.status ?? defaultStatus);
  const [date, setDate] = useState(existing ? getEventCalendarDate(existing) : getTodayLocalDate());
  const [time, setTime] = useState(instantToLocalTimeInput(existing?.startsAt));
  const [placeId, setPlaceId] = useState(existing?.placeId ?? defaultPlaceId);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [error, setError] = useState<string | null>(null);

  const places = data.subjects.filter((s) => s.kind === 'place');

  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!date) {
      setError('Date is required.');
      return;
    }
    if (!title.trim()) {
      setError('Give this event a title.');
      return;
    }
    const cleanTime = time.trim();
    const startsAt = getEditedEventStartsAt(date, cleanTime, existing);
    if (cleanTime && !startsAt) {
      setError('Choose a valid date and time.');
      return;
    }
    const payload = {
      title: title.trim(),
      status,
      date,
      startsAt,
      placeId: placeId || undefined,
      notes: notes.trim() || undefined,
      tagIds,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updateEvent(existing.id, payload)
        : await createEvent(payload);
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
      <div className="field">
        <label htmlFor="evt-title">Title</label>
        <input
          id="evt-title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Taco Bell run or Sunday coffee"
          required
          data-autofocus
        />
        <span className="field-hint">
          Every event is shared between {profiles.kari.name} and {profiles.emi.name}.
        </span>
      </div>

      <div className="form-row-2">
        <DateFieldWithQuickPicks id="evt-date" value={date} onChange={setDate} />
        <div className="field">
          <label htmlFor="evt-time">Time (optional)</label>
          <input
            id="evt-time"
            type="time"
            className="input"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
          <span className="field-hint">Shown in each viewer's local timezone.</span>
        </div>
      </div>

      <div className="form-row-2">
        <div className="field">
          <label htmlFor="evt-status">Status</label>
          <select
            id="evt-status"
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'pending' | 'done')}
          >
            <option value="pending">Pending (Plans)</option>
            <option value="done">Done (Timeline)</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="evt-place">Place (optional)</label>
          <select
            id="evt-place"
            className="select"
            value={placeId}
            onChange={(e) => setPlaceId(e.target.value)}
          >
            <option value="">No linked place</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <label htmlFor="evt-notes">Notes (optional)</label>
        <textarea
          id="evt-notes"
          className="textarea"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Details, ideas, or anything worth remembering..."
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
