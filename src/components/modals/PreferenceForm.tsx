import React, { useState } from 'react';
import { useStore } from '../../data/store';
import {
  SUBJECT_KIND_LABELS,
  type MemberId,
  type PreferenceRecord,
} from '../../types/domain';
import { getTodayLocalDate } from '../../utils/dates';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { TagsPickerField } from './TagsPickerField';

interface PreferenceFormProps {
  existing?: PreferenceRecord;
  defaultPersonId?: MemberId;
  defaultSubjectId?: string;
  onClose: () => void;
}

export const PreferenceForm: React.FC<PreferenceFormProps> = ({
  existing,
  defaultPersonId,
  defaultSubjectId = '',
  onClose,
}) => {
  const { data, profiles, currentUserId, createPreference, updatePreference } = useStore();
  const defaultSubject = defaultSubjectId
    ? data.subjects.find((s) => s.id === defaultSubjectId)
    : undefined;

  const [personId, setPersonId] = useState<MemberId>(
    existing?.personId ?? defaultPersonId ?? currentUserId ?? 'kari'
  );
  const [date, setDate] = useState(existing?.date ?? getTodayLocalDate());
  const [title, setTitle] = useState(existing?.title ?? '');
  const [subjectId, setSubjectId] = useState(existing?.subjectId ?? defaultSubjectId);
  const [subjectName, setSubjectName] = useState(
    existing?.subjectName ?? defaultSubject?.name ?? ''
  );
  const [note, setNote] = useState(existing?.note ?? '');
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
    if (!title.trim()) {
      setError('Add a short title for this preference.');
      return;
    }
    const payload = {
      personId,
      title: title.trim(),
      subjectId: subjectId || undefined,
      subjectName: subjectName.trim() || undefined,
      note: note.trim(),
      date,
      tagIds,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updatePreference(existing.id, payload)
        : await createPreference(payload);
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
          <label htmlFor="pref-person">Whose preference is this?</label>
          <select
            id="pref-person"
            className="select"
            value={personId}
            onChange={(e) => setPersonId(e.target.value as MemberId)}
          >
            <option value="kari">{profiles.kari.name}</option>
            <option value="emi">{profiles.emi.name}</option>
          </select>
        </div>
        <DateFieldWithQuickPicks
          id="pref-date"
          value={date}
          onChange={setDate}
          showQuickPicks={false}
        />
      </div>

      <div className="field">
        <label htmlFor="pref-title">Preference</label>
        <input
          id="pref-title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Iced matcha with oat milk and light ice"
          required
          data-autofocus
        />
      </div>

      <div className="field">
        <label htmlFor="pref-subject">Linked place or thing (optional)</label>
        <select
          id="pref-subject"
          className="select"
          value={subjectId}
          onChange={(e) => {
            const nextId = e.target.value;
            setSubjectId(nextId);
            const found = data.subjects.find((s) => s.id === nextId);
            setSubjectName(found ? found.name : '');
          }}
        >
          <option value="">No specific subject</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({SUBJECT_KIND_LABELS[s.kind]})
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="pref-note">Note</label>
        <textarea
          id="pref-note"
          className="textarea"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="How they like it ordered or what to skip..."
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
