import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { useStore } from '../../data/store';
import type {
  MemberId,
  PreferenceCategory,
  PreferenceRecord,
} from '../../types/domain';
import { SubjectCombobox } from './SubjectCombobox';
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
  const {
    data,
    profiles,
    currentUserId,
    preferenceCategories,
    createTaxonomy,
    createPreference,
    updatePreference,
  } = useStore();
  const defaultSubject = defaultSubjectId
    ? data.subjects.find((s) => s.id === defaultSubjectId)
    : undefined;

  const [personId, setPersonId] = useState<MemberId>(
    existing?.personId ?? defaultPersonId ?? currentUserId ?? 'kari'
  );
  const [category, setCategory] = useState<PreferenceCategory>(existing?.category ?? 'other');
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [subjectId, setSubjectId] = useState(existing?.subjectId ?? defaultSubjectId);
  const [subjectName, setSubjectName] = useState(
    existing?.subjectName ?? defaultSubject?.name ?? ''
  );
  const [note, setNote] = useState(existing?.note ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(
      existing &&
        (existing.note || existing.subjectId || existing.subjectName || existing.tagIds.length > 0)
    ) || Boolean(defaultSubjectId)
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAddCategory = async () => {
    const clean = newCatInput.trim();
    if (!clean || addingCat) return;
    setAddingCat(true);
    setCatError(null);
    try {
      const created = await createTaxonomy('preference_category', clean);
      if (!created) {
        setCatError('Could not add that category. Check your database migration or connection.');
        return;
      }
      setCategory(created.slug);
      setNewCatInput('');
      setShowNewCat(false);
    } finally {
      setAddingCat(false);
    }
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!title.trim()) {
      setError('Add a short title for this preference.');
      return;
    }
    const payload = {
      personId,
      category,
      title: title.trim(),
      subjectId: subjectId || undefined,
      subjectName: subjectName.trim() || undefined,
      note: note.trim(),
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
        void submit();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          void submit();
        }
      }}
    >
      <div className="form-row-2">
        <div className="field">
          <label htmlFor="pref-person">For *</label>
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
        <div className="field">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="pref-category">Category (optional)</label>
            <button
              type="button"
              className="btn btn-ghost btn-sm !min-h-0 !py-0.5 !px-1.5 text-[0.74rem]"
              onClick={() => {
                setShowNewCat((prev) => !prev);
                setCatError(null);
              }}
            >
              {showNewCat ? <X size={12} /> : <Plus size={12} />}
              {showNewCat ? 'Cancel' : 'New'}
            </button>
          </div>
          <select
            id="pref-category"
            className="select"
            value={category}
            onChange={(e) => setCategory(e.target.value as PreferenceCategory)}
          >
            {preferenceCategories.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showNewCat && (
        <div className="rounded-xl border border-border bg-surface-tint/60 p-2.5 flex flex-col gap-1.5">
          <div className="inline-tag-add">
            <input
              type="text"
              className="input"
              value={newCatInput}
              onChange={(e) => setNewCatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddCategory();
                }
              }}
              placeholder="New category (e.g. Skincare, Music)..."
              aria-label="New category name"
              disabled={addingCat}
              autoFocus
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleAddCategory()}
              disabled={addingCat || !newCatInput.trim()}
            >
              <Plus size={14} />
              Add
            </button>
          </div>
          {catError && (
            <p className="m-0 text-[0.76rem] text-danger" role="alert">
              {catError}
            </p>
          )}
        </div>
      )}

      <div className="field">
        <label htmlFor="pref-title">Preference *</label>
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

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore ? 'Hide details' : 'More details (place, note, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          <SubjectCombobox
            id="pref-subject"
            label="Linked place or item (optional)"
            placeholder="Search or create a place/item..."
            valueId={subjectId}
            valueName={subjectName}
            defaultCreateKind="place"
            allowFreeText
            onChange={(next) => {
              setSubjectId(next.subjectId);
              setSubjectName(next.subjectName);
            }}
          />

          <div className="field">
            <label htmlFor="pref-note">Note (optional)</label>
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
            {existing ? 'Save changes' : 'Save preference'}
          </button>
        </div>
      </div>
    </form>
  );
};
