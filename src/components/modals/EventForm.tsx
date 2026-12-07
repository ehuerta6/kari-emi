import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import type { EventRecord } from '../../types/domain';
import {
  getEditedEventStartsAt,
  getEventCalendarDate,
  getTodayLocalDate,
  instantToLocalTimeInput,
} from '../../utils/dates';
import { PhotoStrip } from '../PhotoStrip';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { SubjectCombobox } from './SubjectCombobox';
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
  const initialPlaceId = existing?.placeId ?? defaultPlaceId;
  const initialPlace = initialPlaceId
    ? data.subjects.find((s) => s.id === initialPlaceId)
    : undefined;

  const [title, setTitle] = useState(existing?.title ?? defaultTitle);
  const [status, setStatus] = useState<'pending' | 'done'>(existing?.status ?? defaultStatus);
  const [date, setDate] = useState(
    existing ? getEventCalendarDate(existing) : defaultStatus === 'done' ? getTodayLocalDate() : ''
  );
  const [time, setTime] = useState(instantToLocalTimeInput(existing?.startsAt));
  const [placeId, setPlaceId] = useState(initialPlaceId);
  const [placeName, setPlaceName] = useState(initialPlace?.name ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(existing && (existing.placeId || existing.notes || existing.tagIds.length > 0)) ||
      Boolean(defaultPlaceId)
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isDateRequired = status === 'done';

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!title.trim()) {
      setError('Give this event a title.');
      return;
    }
    if (isDateRequired && !date) {
      setError('Completed events need a date so they appear on the Timeline.');
      return;
    }
    const cleanTime = time.trim();
    if (cleanTime && !date) {
      setError('Pick a date before setting a time.');
      return;
    }
    const startsAt = date ? getEditedEventStartsAt(date, cleanTime, existing) : undefined;
    if (cleanTime && !startsAt) {
      setError('Choose a valid date and time.');
      return;
    }
    const payload = {
      title: title.trim(),
      status,
      date: date || undefined,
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
        <label htmlFor="evt-title">Title *</label>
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
          Shared between {profiles.kari.name} and {profiles.emi.name}.
        </span>
      </div>

      <div className="form-row-2">
        <DateFieldWithQuickPicks
          id="evt-date"
          label={isDateRequired ? 'Date *' : 'Date (optional — leave blank for Someday)'}
          value={date}
          onChange={setDate}
          required={isDateRequired}
          allowSomeday={!isDateRequired}
        />
        <div className="field">
          <label htmlFor="evt-time">Time (optional)</label>
          <input
            id="evt-time"
            type="time"
            className="input"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            disabled={!date}
          />
          <span className="field-hint">
            {date ? "Shown in each viewer's local timezone." : 'Pick a date first to add a time.'}
          </span>
        </div>
      </div>

      <div className="field">
        <label htmlFor="evt-status">Status</label>
        <select
          id="evt-status"
          className="select"
          value={status}
          onChange={(e) => {
            const next = e.target.value as 'pending' | 'done';
            setStatus(next);
            if (next === 'done' && !date) setDate(getTodayLocalDate());
          }}
        >
          <option value="pending">Pending (Upcoming plans / Someday)</option>
          <option value="done">Done (Past event)</option>
        </select>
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
          {showMore ? 'Hide details' : 'More details (place, notes, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          <SubjectCombobox
            id="evt-place"
            label="Place (optional)"
            placeholder="Search or create a place..."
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
              existing
                ? { createdAt: existing.createdAt, createdBy: existing.createdBy }
                : undefined
            }
          />
        </>
      )}

      {existing && (
        <div className="field">
          <label>Photos (optional, up to 3)</label>
          <PhotoStrip
            entityType="event"
            entityId={existing.id}
            photos={data.events.find((e) => e.id === existing.id)?.photos ?? existing.photos}
            editable
          />
        </div>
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
            {existing ? 'Save changes' : status === 'done' ? 'Save event' : 'Save plan'}
          </button>
        </div>
      </div>
    </form>
  );
};
