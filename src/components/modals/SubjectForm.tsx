import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import type { SubjectKind, SubjectRecord } from '../../types/domain';
import { SubjectCombobox } from './SubjectCombobox';
import { TagsPickerField } from './TagsPickerField';

interface SubjectFormProps {
  existing?: SubjectRecord;
  defaultKind?: SubjectKind;
  lockKind?: boolean;
  defaultParentPlaceId?: string;
  defaultName?: string;
  onClose: () => void;
}

export const SubjectForm: React.FC<SubjectFormProps> = ({
  existing,
  defaultKind = 'place',
  lockKind = false,
  defaultParentPlaceId = '',
  defaultName = '',
  onClose,
}) => {
  const { data, subjectTypes, getSubjectTypeLabel, createSubject, updateSubject } = useStore();
  const lockedLabel = getSubjectTypeLabel(defaultKind).toLowerCase();
  const initialParentId = existing?.parentPlaceId ?? defaultParentPlaceId;
  const initialParent = initialParentId
    ? data.subjects.find((s) => s.id === initialParentId)
    : undefined;

  const [name, setName] = useState(existing?.name ?? defaultName);
  const [kind, setKind] = useState<SubjectKind>(existing?.kind ?? defaultKind);
  const [parentPlaceId, setParentPlaceId] = useState(initialParentId);
  const [parentPlaceName, setParentPlaceName] = useState(initialParent?.name ?? '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [date, setDate] = useState(existing?.date ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(existing && (existing.notes || existing.date || existing.tagIds.length > 0))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError(`Add a name for this ${getSubjectTypeLabel(kind).toLowerCase()}.`);
      return;
    }
    const payload = {
      name: name.trim(),
      kind,
      parentPlaceId: kind === 'menu_item' && parentPlaceId ? parentPlaceId : undefined,
      location: kind === 'place' ? location.trim() || undefined : undefined,
      date: date.trim() || undefined,
      notes: notes.trim() || undefined,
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
        void submit();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          void submit();
        }
      }}
    >
      {lockKind ? (
        <div className="field">
          <label htmlFor="sub-name">Name *</label>
          <input
            id="sub-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              kind === 'place'
                ? 'e.g. Taco Bell, Downtown Corner Café...'
                : kind === 'menu_item'
                  ? 'e.g. Crunchwrap Supreme, Iced Matcha...'
                  : 'e.g. Past Lives, Bowling night...'
            }
            required
            data-autofocus
          />
        </div>
      ) : (
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="sub-name">Name *</label>
            <input
              id="sub-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Taco Bell, Crunchwrap, Past Lives..."
              required
              data-autofocus
            />
          </div>

          <div className="field">
            <label htmlFor="sub-kind">Type *</label>
            <select
              id="sub-kind"
              className="select"
              value={kind}
              onChange={(e) => setKind(e.target.value as SubjectKind)}
            >
              {subjectTypes.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {kind === 'menu_item' && (
        <SubjectCombobox
          id="sub-parent"
          label="Parent place (optional)"
          placeholder="Search or create a place..."
          valueId={parentPlaceId}
          valueName={parentPlaceName}
          filterKind="place"
          defaultCreateKind="place"
          onChange={(next) => {
            setParentPlaceId(next.subjectId);
            setParentPlaceName(next.subjectName);
          }}
        />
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

      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ paddingLeft: 4 }}
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
        >
          {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showMore ? 'Hide details' : 'More details (date for Timeline, notes, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sub-date">Date (optional — shows on Timeline)</label>
              {date && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.75rem]"
                  onClick={() => setDate('')}
                >
                  Clear date
                </button>
              )}
            </div>
            <input
              id="sub-date"
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sub-notes">Notes (optional)</label>
            <textarea
              id="sub-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes, highlights, or details..."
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
            {existing
              ? 'Save changes'
              : lockKind
                ? `Save ${lockedLabel}`
                : `Save ${getSubjectTypeLabel(kind).toLowerCase()}`}
          </button>
        </div>
      </div>
    </form>
  );
};
