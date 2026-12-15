import React, { useRef, useState } from 'react';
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
  const { data, createEvent, updateEvent } = useStore();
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
  const [item, setItem] = useState(() => {
    const selected = data.subjects.find((subject) => subject.id === existing?.subjectId);
    return { subjectId: selected?.id ?? '', subjectName: selected?.name ?? existing?.subjectName ?? '' };
  });
  const [removeItems, setRemoveItems] = useState<string[]>([]);
  const [itemChanged, setItemChanged] = useState(false);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(
      existing && (
        existing.itemIds?.length || existing.placeId || existing.subjectId || existing.subjectName ||
        existing.notes || existing.tagIds.length > 0 || existing.startsAt
      )
    ) || Boolean(defaultPlaceId)
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const autoFilledDateRef = useRef(!existing && defaultStatus === 'done');

  const isDateRequired = status === 'done';

  const handleDateChange = (nextDate: string) => {
    autoFilledDateRef.current = false;
    setDate(nextDate);
    if (!nextDate) {
      setTime('');
    }
  };

  const handleStatusChange = (next: 'pending' | 'done') => {
    setStatus(next);
    if (next === 'done' && !date) {
      autoFilledDateRef.current = true;
      setDate(getTodayLocalDate());
    } else if (next === 'pending' && autoFilledDateRef.current) {
      autoFilledDateRef.current = false;
      setDate('');
      setTime('');
    }
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!title.trim()) {
      setError('Give this event a title.');
      return;
    }
    if (isDateRequired && !date) {
      setError('Memories need a date so they appear on the Timeline.');
      return;
    }
    const cleanTime = time.trim();
    if (cleanTime && !date) {
      setShowMore(true);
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
      ...(itemChanged ? {
        subjectId: item.subjectId || undefined,
        subjectName: item.subjectName.trim() || undefined,
      } : {}),
      notes: notes.trim() || undefined,
      tagIds,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updateEvent(existing.id, payload, removeItems)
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
      {existing && (
        <div className="field">
          <label>Type</label>
          <div className="segmented w-fit" role="group" aria-label="Event type">
            <button
              type="button"
              className={`segmented-btn ${status === 'pending' ? 'active' : ''}`}
              aria-pressed={status === 'pending'}
              onClick={() => handleStatusChange('pending')}
            >
              Plan / Idea
            </button>
            <button
              type="button"
              className={`segmented-btn ${status === 'done' ? 'active' : ''}`}
              aria-pressed={status === 'done'}
              onClick={() => handleStatusChange('done')}
            >
              Memory
            </button>
          </div>
        </div>
      )}

      <div className="field">
        <label htmlFor="evt-title">Title *</label>
        <input
          id="evt-title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            status === 'done'
              ? 'e.g. Saturday sushi night, Road trip to Ruidoso...'
              : 'e.g. Sunday coffee, Pottery class...'
          }
          required
          data-autofocus
        />
      </div>

      <DateFieldWithQuickPicks
        id="evt-date"
        label={isDateRequired ? 'Date *' : 'Date (leave blank for Someday)'}
        value={date}
        onChange={handleDateChange}
        required={isDateRequired}
        allowSomeday={!isDateRequired}
        presetMode={status === 'done' ? 'past' : 'future'}
      />

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore ? 'Hide details' : 'More details (time, place, notes, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          {(existing || status === 'pending') && (
            <SubjectCombobox
              explicitSelection
              id="evt-subject"
              label="Main item (optional)"
              placeholder="Search a saved item or type a name..."
              valueId={item.subjectId}
              valueName={item.subjectName}
              allowFreeText
              defaultCreateKind="movie"
              onChange={(next) => {
                setItem(next);
                setItemChanged(true);
              }}
            />
          )}
          {!!existing?.itemIds?.length && (
            <fieldset className="field">
              <legend>Keep in this memory</legend>
              {existing.itemIds.map(id => {
                const saved = data.subjects.find(subject => subject.id === id);
                if (!saved || id === item.subjectId) return null;
                return (
                  <label key={id} className="flex items-center gap-2 py-2">
                    <input type="checkbox" checked={!removeItems.includes(id)}
                      onChange={e => setRemoveItems(e.target.checked
                        ? removeItems.filter(key => key !== id) : [...removeItems, id])} />
                    {saved.name}
                  </label>
                );
              })}
              <span className="field-hint">Reviews stay with this memory even if you uncheck an item.</span>
            </fieldset>
          )}
          <div className="field">
            <label htmlFor="evt-time">Time (optional)</label>
            <input
              id="evt-time"
              type="time"
              className="input max-w-[180px]"
              value={time}
              onChange={(e) => {
                if (e.target.value) autoFilledDateRef.current = false;
                setTime(e.target.value);
              }}
              disabled={!date}
            />
            {!date && <span className="field-hint">Pick a date first to add a time.</span>}
          </div>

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
            {existing ? 'Save changes' : status === 'done' ? 'Save memory' : date ? 'Save plan' : 'Save idea'}
          </button>
        </div>
      </div>
    </form>
  );
};
