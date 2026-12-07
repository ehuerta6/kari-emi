import React, { useState } from 'react';
import { useStore } from '../../data/store';
import {
  SUBJECT_KIND_LABELS,
  type SubjectKind,
  type SubjectRecord,
} from '../../types/domain';
import { getTodayLocalDate } from '../../utils/dates';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { TagsPickerField } from './TagsPickerField';

interface SubjectFormProps {
  existing?: SubjectRecord;
  defaultKind?: SubjectKind;
  defaultParentPlaceId?: string;
  defaultName?: string;
  onClose: () => void;
}

export const SubjectForm: React.FC<SubjectFormProps> = ({
  existing,
  defaultKind = 'place',
  defaultParentPlaceId = '',
  defaultName = '',
  onClose,
}) => {
  const { data, createSubject, updateSubject } = useStore();
  const [name, setName] = useState(existing?.name ?? defaultName);
  const [kind, setKind] = useState<SubjectKind>(existing?.kind ?? defaultKind);
  const [date, setDate] = useState(existing?.date ?? getTodayLocalDate());
  const [parentPlaceId, setParentPlaceId] = useState(
    existing?.parentPlaceId ?? defaultParentPlaceId
  );
  const [location, setLocation] = useState(existing?.location ?? '');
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
    if (!name.trim()) {
      setError('Add a name for this place or thing.');
      return;
    }
    const payload = {
      name: name.trim(),
      kind,
      parentPlaceId: kind === 'menu_item' && parentPlaceId ? parentPlaceId : undefined,
      location: kind === 'place' ? location.trim() || undefined : undefined,
      notes: notes.trim() || undefined,
      date,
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
        <label htmlFor="sub-name">Name</label>
        <input
          id="sub-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Taco Bell, Crunchwrap Supreme, Past Lives..."
          required
          data-autofocus
        />
      </div>

      <div className="form-row-2">
        <div className="field">
          <label htmlFor="sub-kind">Type</label>
          <select
            id="sub-kind"
            className="select"
            value={kind}
            onChange={(e) => setKind(e.target.value as SubjectKind)}
          >
            {(Object.keys(SUBJECT_KIND_LABELS) as SubjectKind[]).map((k) => (
              <option key={k} value={k}>
                {SUBJECT_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        <DateFieldWithQuickPicks
          id="sub-date"
          value={date}
          onChange={setDate}
          showQuickPicks={false}
        />
      </div>

      {kind === 'menu_item' && (
        <div className="field">
          <label htmlFor="sub-parent">Parent place (optional)</label>
          <select
            id="sub-parent"
            className="select"
            value={parentPlaceId}
            onChange={(e) => setParentPlaceId(e.target.value)}
          >
            <option value="">No parent place</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {kind === 'place' && (
        <div className="field">
          <label htmlFor="sub-location">Location / address (optional)</label>
          <input
            id="sub-location"
            className="input"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Downtown, street address, or a Google Maps link"
          />
        </div>
      )}

      <div className="field">
        <label htmlFor="sub-notes">Notes (optional)</label>
        <textarea
          id="sub-notes"
          className="textarea"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Anything worth remembering about this place or thing..."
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
