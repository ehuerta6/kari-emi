import React, { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useStore } from '../../data/store';
import type { SubjectKind } from '../../types/domain';
import { sortSubjectsNewestFirst } from '../../utils/subjects';

interface SubjectComboboxProps {
  id: string;
  label: string;
  placeholder?: string;
  valueId: string;
  valueName: string;
  filterKind?: SubjectKind;
  defaultCreateKind?: SubjectKind;
  allowFreeText?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  hint?: string;
  onChange: (next: { subjectId: string; subjectName: string }) => void;
}

export const SubjectCombobox: React.FC<SubjectComboboxProps> = ({
  id,
  label,
  placeholder = 'Search or type a name...',
  valueId,
  valueName,
  filterKind,
  defaultCreateKind = 'place',
  allowFreeText = false,
  required = false,
  autoFocus = false,
  hint,
  onChange,
}) => {
  const { data, subjectTypes, getSubjectTypeLabel, createSubject } = useStore();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createKind, setCreateKind] = useState<SubjectKind>(filterKind ?? defaultCreateKind);

  const candidates = useMemo(() => {
    const basePool = filterKind
      ? data.subjects.filter((s) => s.kind === filterKind)
      : data.subjects;
    const pool = sortSubjectsNewestFirst(basePool);
    const q = valueName.trim().toLowerCase();
    if (!q) return pool.slice(0, 8);
    return pool
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          getSubjectTypeLabel(s.kind).toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [data.subjects, filterKind, getSubjectTypeLabel, valueName]);

  const trimmed = valueName.trim();
  const hasExactMatch = useMemo(() => {
    if (!trimmed) return false;
    return data.subjects.some(
      (s) =>
        (!filterKind || s.kind === filterKind) &&
        s.name.toLowerCase() === trimmed.toLowerCase()
    );
  }, [data.subjects, filterKind, trimmed]);

  const handleInputChange = (nextText: string) => {
    const exact = data.subjects.find(
      (s) =>
        (!filterKind || s.kind === filterKind) &&
        s.name.toLowerCase() === nextText.trim().toLowerCase()
    );
    if (exact) {
      onChange({ subjectId: exact.id, subjectName: exact.name });
    } else {
      onChange({ subjectId: '', subjectName: nextText });
    }
    setOpen(true);
  };

  const handleCreateInline = async () => {
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const created = await createSubject({
        name: trimmed,
        kind: filterKind ?? createKind,
        tagIds: [],
      });
      if (created) {
        onChange({ subjectId: created.id, subjectName: created.name });
        setOpen(false);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="field" style={{ position: 'relative' }}>
      <label htmlFor={id}>{label}</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          id={id}
          className="input"
          style={{ paddingRight: valueName ? 34 : undefined }}
          value={valueName}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 160);
          }}
          placeholder={placeholder}
          required={required}
          data-autofocus={autoFocus ? '' : undefined}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
        />
        {valueName && (
          <button
            type="button"
            className="icon-btn"
            style={{ position: 'absolute', right: 4, width: 26, height: 26 }}
            aria-label="Clear selection"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange({ subjectId: '', subjectName: '' });
              setOpen(false);
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {valueId && (
        <span className="field-hint">
          Linked to saved {getSubjectTypeLabel(data.subjects.find((s) => s.id === valueId)?.kind ?? 'other').toLowerCase()}.
        </span>
      )}
      {!valueId && trimmed && allowFreeText && (
        <span className="field-hint">
          Will be saved as plain text, or click below to save it for reuse.
        </span>
      )}
      {!valueId && !trimmed && hint && <span className="field-hint">{hint}</span>}

      {open && (candidates.length > 0 || (trimmed && !hasExactMatch)) && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 40,
            background: '#ffffff',
            border: '1px solid var(--color-border-strong)',
            borderRadius: '10px',
            boxShadow: 'var(--shadow-float)',
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            maxHeight: 220,
            overflowY: 'auto',
          }}
        >
          {candidates.map((sub) => (
            <button
              key={sub.id}
              type="button"
              role="option"
              aria-selected={valueId === sub.id}
              className="btn btn-ghost btn-sm"
              style={{
                justifyContent: 'space-between',
                width: '100%',
                fontWeight: valueId === sub.id ? 600 : 500,
              }}
              onClick={() => {
                onChange({ subjectId: sub.id, subjectName: sub.name });
                setOpen(false);
              }}
            >
              <span>{sub.name}</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-ink-muted)' }}>
                {getSubjectTypeLabel(sub.kind)}
              </span>
            </button>
          ))}

          {trimmed && !hasExactMatch && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                borderTop: candidates.length > 0 ? '1px solid var(--color-border)' : undefined,
                paddingTop: candidates.length > 0 ? 6 : 0,
                marginTop: candidates.length > 0 ? 4 : 0,
              }}
            >
              {!filterKind && (
                <select
                  className="select"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.76rem' }}
                  aria-label="Item type"
                  value={createKind}
                  onChange={(e) => setCreateKind(e.target.value as SubjectKind)}
                >
                  {subjectTypes.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.label}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, justifyContent: 'flex-start' }}
                disabled={creating}
                onClick={() => void handleCreateInline()}
              >
                <Plus size={13} />
                {creating
                  ? 'Saving...'
                  : `Save “${trimmed}” as ${getSubjectTypeLabel(filterKind ?? createKind).toLowerCase()}`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
