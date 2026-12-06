import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useStore } from '../../data/store';
import type { MemberId } from '../../types/domain';
import { formatAuditTimestamp } from '../../utils/dates';

interface TagsPickerFieldProps {
  tagIds: string[];
  onChange: (next: string[]) => void;
  existingAudit?: { createdAt: string; createdBy: MemberId };
}

export const TagsPickerField: React.FC<TagsPickerFieldProps> = ({
  tagIds,
  onChange,
  existingAudit,
}) => {
  const { data, profiles, createTag } = useStore();
  const [newTagInput, setNewTagInput] = useState('');

  const toggleTag = (id: string) => {
    onChange(tagIds.includes(id) ? tagIds.filter((x) => x !== id) : [...tagIds, id]);
  };

  const handleAddInlineTag = () => {
    const clean = newTagInput.trim();
    if (!clean) return;
    const created = createTag(clean);
    if (!tagIds.includes(created.id)) {
      onChange([...tagIds, created.id]);
    }
    setNewTagInput('');
  };

  return (
    <>
      <div className="field">
        <label>Tags</label>
        <div className="tag-filter-row">
          {data.tags.map((t) => {
            const active = tagIds.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className={`tag-chip ${active ? 'active' : ''}`}
                onClick={() => toggleTag(t.id)}
                aria-pressed={active}
              >
                #{t.name}
              </button>
            );
          })}
        </div>
        <div className="inline-tag-add">
          <input
            type="text"
            className="input"
            value={newTagInput}
            onChange={(e) => setNewTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddInlineTag();
              }
            }}
            placeholder="New tag..."
            aria-label="New tag"
          />
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddInlineTag}>
            <Plus size={14} />
            Add
          </button>
        </div>
      </div>

      {existingAudit && (
        <div className="audit-box">
          Created {formatAuditTimestamp(existingAudit.createdAt)} by{' '}
          <strong>{profiles[existingAudit.createdBy].name}</strong> (this system timestamp stays
          unchanged when you edit the visible date).
        </div>
      )}
    </>
  );
};
