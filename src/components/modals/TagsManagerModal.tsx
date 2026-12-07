import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../../data/store';
import { Modal } from './Modal';

export const TagsManagerModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { data, createTag, renameTag, deleteTag } = useStore();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const usageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const allCards = [
      ...data.events,
      ...data.subjects,
      ...data.reviews,
      ...data.preferences,
      ...data.wishlist,
    ];
    for (const card of allCards) {
      for (const tid of card.tagIds) {
        counts.set(tid, (counts.get(tid) ?? 0) + 1);
      }
    }
    return counts;
  }, [data]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createTag(newName);
      if (created) {
        setNewName('');
        setNotice(`Added #${created.name}.`);
      } else {
        setError('Could not create that tag. Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRename = async (tagId: string, oldName: string) => {
    const clean = editValue.trim().toLowerCase().replace(/^#+/, '');
    if (!clean || saving) return;
    if (clean === oldName.toLowerCase()) {
      setEditingId(null);
      return;
    }
    const count = usageCounts.get(tagId) ?? 0;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const result = await renameTag(tagId, clean);
      if (result.ok) {
        setEditingId(null);
        const cardLabel = count === 1 ? '1 card' : `${count} cards`;
        if (result.mergedInto) {
          setNotice(`Merged #${oldName} into #${result.mergedInto} across ${cardLabel}.`);
        } else {
          setNotice(`Renamed #${oldName} → #${clean} across ${cardLabel}.`);
        }
      } else {
        setError('Could not rename that tag. Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tagId: string, oldName: string) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (await deleteTag(tagId)) {
        setConfirmDeleteId(null);
        setNotice(`Removed #${oldName} from all cards.`);
      } else {
        setError('Could not delete that tag. Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Manage shared tags" titleId="tags-modal-title" maxWidth={500} onClose={onClose}>
      <p className="m-0 mb-3.5 text-[0.86rem] text-ink-secondary">
        Renaming a tag updates every tagged card automatically. Renaming to an existing tag merges
        both without duplicates.
      </p>

      <form className="inline-tag-add mb-3.5" onSubmit={handleCreate}>
        <input
          className="input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New tag (e.g. snack, weekend, dessert)"
          aria-label="New tag name"
          data-autofocus
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !newName.trim()}>
          <Plus size={14} />
          Create
        </button>
      </form>

      {notice && (
        <p className="form-info m-0 mb-2.5" role="status" aria-live="polite">
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error m-0 mb-2.5" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {data.tags.map((tag) => {
          const count = usageCounts.get(tag.id) ?? 0;
          return (
            <div
              key={tag.id}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-border bg-surface-tint"
            >
              {editingId === tag.id ? (
                <form
                  className="flex items-center gap-1.5 flex-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRename(tag.id, tag.name);
                  }}
                >
                  <input
                    className="input !py-1 !px-2 text-[0.86rem]"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    aria-label={`Rename tag ${tag.name}`}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={saving || !editValue.trim()}
                    aria-label="Save tag name"
                  >
                    <Check size={13} />
                    Save
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Cancel rename"
                    onClick={() => setEditingId(null)}
                  >
                    <X size={14} />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-ink truncate">#{tag.name}</span>
                  <span className="text-[0.76rem] text-ink-muted whitespace-nowrap">
                    {count} {count === 1 ? 'card' : 'cards'}
                  </span>
                </div>
              )}

              {editingId !== tag.id && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {confirmDeleteId === tag.id ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={saving}
                        onClick={() => void handleDelete(tag.id, tag.name)}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setEditingId(tag.id);
                          setEditValue(tag.name);
                          setConfirmDeleteId(null);
                        }}
                      >
                        <Pencil size={12} />
                        Rename
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={`Delete tag ${tag.name}`}
                        onClick={() => setConfirmDeleteId(tag.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
};
