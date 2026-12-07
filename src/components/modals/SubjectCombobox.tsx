import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { useStore } from '../../data/store';
import { formatTitleWithYear } from '../../lib/tmdb';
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
  const [activeIndex, setActiveIndex] = useState(-1);
  const [creating, setCreating] = useState(false);
  const [createKind, setCreateKind] = useState<SubjectKind>(filterKind ?? defaultCreateKind);

  const candidates = useMemo(() => {
    const basePool = filterKind
      ? data.subjects.filter((s) => s.kind === filterKind)
      : data.subjects;
    const pool = sortSubjectsNewestFirst(basePool);
    const q = valueName.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        getSubjectTypeLabel(s.kind).toLowerCase().includes(q)
    );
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

  const clampedActiveIndex =
    open && activeIndex >= 0 && activeIndex < candidates.length ? activeIndex : -1;
  const activeOptionId =
    clampedActiveIndex >= 0 ? `${id}-opt-${candidates[clampedActiveIndex].id}` : undefined;

  useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  const handleInputChange = (nextText: string) => {
    const normalized = nextText.trim().toLowerCase();
    const matches = normalized
      ? data.subjects.filter(
          (s) => (!filterKind || s.kind === filterKind) && s.name.toLowerCase() === normalized
        )
      : [];
    if (matches.length === 1) {
      onChange({ subjectId: matches[0].id, subjectName: matches[0].name });
    } else {
      onChange({ subjectId: '', subjectName: nextText });
    }
    setActiveIndex(-1);
    setOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(candidates.length > 0 ? 0 : -1);
      } else if (candidates.length > 0) {
        setActiveIndex((prev) => (prev + 1) % candidates.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(candidates.length > 0 ? candidates.length - 1 : -1);
      } else if (candidates.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? candidates.length - 1 : prev - 1));
      }
    } else if (e.key === 'Home' && open && candidates.length > 0) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && open && candidates.length > 0) {
      e.preventDefault();
      setActiveIndex(candidates.length - 1);
    } else if (e.key === 'Enter' && open && clampedActiveIndex >= 0) {
      e.preventDefault();
      const chosen = candidates[clampedActiveIndex];
      onChange({ subjectId: chosen.id, subjectName: chosen.name });
      setOpen(false);
      setActiveIndex(-1);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setActiveIndex(-1);
    }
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
        setActiveIndex(-1);
      }
    } finally {
      setCreating(false);
    }
  };

  const showListbox = Boolean(open && (candidates.length > 0 || (trimmed && !hasExactMatch)));

  return (
    <div className="field" style={{ position: 'relative' }}>
      <label htmlFor={id}>{label}</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          id={id}
          className="input select-combobox"
          style={{ paddingRight: 34 }}
          value={valueName}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => {
              setOpen(false);
              setActiveIndex(-1);
            }, 160);
          }}
          placeholder={placeholder}
          required={required}
          data-autofocus={autoFocus ? '' : undefined}
          autoComplete="off"
          role="combobox"
          aria-expanded={showListbox}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
        />
        {valueName ? (
          <button
            type="button"
            className="icon-btn"
            style={{ position: 'absolute', right: 4, width: 26, height: 26 }}
            aria-label="Clear selection"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange({ subjectId: '', subjectName: '' });
              setOpen(false);
              setActiveIndex(-1);
            }}
          >
            <X size={13} />
          </button>
        ) : (
          <ChevronDown
            size={15}
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 10,
              pointerEvents: 'none',
              color: 'var(--color-ink-muted)',
            }}
          />
        )}
      </div>

      {valueId && (
        <span className="field-hint">
          Linked to saved{' '}
          {getSubjectTypeLabel(
            data.subjects.find((s) => s.id === valueId)?.kind ?? 'other'
          ).toLowerCase()}
          .
        </span>
      )}
      {!valueId && trimmed && allowFreeText && (
        <span className="field-hint">
          Will be saved as plain text, or click below to save it for reuse.
        </span>
      )}
      {!valueId && !trimmed && hint && <span className="field-hint">{hint}</span>}

      {showListbox && (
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
          {candidates.map((sub, idx) => {
            const isHighlighted = idx === clampedActiveIndex;
            return (
              <button
                key={sub.id}
                id={`${id}-opt-${sub.id}`}
                type="button"
                role="option"
                aria-selected={valueId === sub.id}
                className="btn btn-ghost btn-sm"
                style={{
                  justifyContent: 'space-between',
                  width: '100%',
                  fontWeight: valueId === sub.id ? 600 : 500,
                  background: isHighlighted ? 'var(--color-accent-soft)' : undefined,
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange({ subjectId: sub.id, subjectName: sub.name });
                  setOpen(false);
                  setActiveIndex(-1);
                }}
              >
                <span>{formatTitleWithYear(sub.name, sub.releaseYear)}</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--color-ink-muted)' }}>
                  {[getSubjectTypeLabel(sub.kind), sub.kind === 'place' ? sub.locations?.[0]?.label : sub.date]
                    .filter(Boolean).join(' · ')}
                </span>
              </button>
            );
          })}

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
