import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore } from '../../data/store';
import { Modal } from './Modal';

export const TagsManagerModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { data, createTag, renameTag, deleteTag } = useStore();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const save = async (action: () => Promise<unknown>, onSaved: () => void) => {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      if (await action()) onSaved();
      else setError(true);
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    void save(() => createTag(newName), () => setNewName(''));
  };

  return (
    <Modal title="Shared tags" titleId="tags-modal-title" maxWidth={480} onClose={onClose}>
      <p style={{ margin: '0 0 14px', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
        Tags help search and filter cards without changing card colors. Deleting a tag only removes
        its links and keeps all cards intact.
      </p>

      <form className="inline-tag-add" style={{ marginBottom: 16 }} onSubmit={handleCreate}>
        <input
          className="input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New tag (e.g. weekend, dessert)"
          aria-label="New tag name"
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
          <Plus size={14} />
          Create
        </button>
      </form>

      {error && <p className="form-error" role="alert">Could not save that tag change. Try again.</p>}

      <div className="card-stack" style={{ gap: 8 }}>
        {data.tags.map((tag) => (
          <div
            key={tag.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              background: 'var(--surface-tint)',
            }}
          >
            {editingId === tag.id ? (
              <div style={{ display: 'flex', gap: 6, flex: 1 }}>
                <input
                  className="input"
                  style={{ padding: '4px 8px' }}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={saving || !editValue.trim()}
                  onClick={() => void save(() => renameTag(tag.id, editValue), () => setEditingId(null))}
                >
                  Save
                </button>
              </div>
            ) : (
              <span style={{ fontWeight: 500 }}>#{tag.name}</span>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {confirmDeleteId === tag.id ? (
                <>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={saving}
                    onClick={() => void save(() => deleteTag(tag.id), () => setConfirmDeleteId(null))}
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
                  {editingId !== tag.id && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setEditingId(tag.id);
                        setEditValue(tag.name);
                      }}
                    >
                      Rename
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={`Delete tag ${tag.name}`}
                    onClick={() => setConfirmDeleteId(tag.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
};
