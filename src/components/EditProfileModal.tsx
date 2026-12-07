import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useStore } from '../data/store';
import type { MemberId } from '../types/domain';
import { Modal } from './modals/Modal';

interface EditProfileModalProps {
  memberId: MemberId;
  onClose: () => void;
  onSaved?: (name: string) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  memberId,
  onClose,
  onSaved,
}) => {
  const { profiles, isLocalDemo, updateProfile, resetDemoData } = useStore();
  const profile = profiles[memberId];

  const [name, setName] = useState(profile.name);
  const [shortBio, setShortBio] = useState(profile.shortBio);
  const [error, setError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (saving) return;
    setError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      const saved = await updateProfile(memberId, {
        name: cleanName,
        shortBio: shortBio.trim(),
      });
      if (!saved) {
        setError('Could not save your profile. Try again.');
        return;
      }
      onSaved?.(cleanName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Edit your profile" titleId="edit-profile-title" maxWidth={460} onClose={onClose}>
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
          <label htmlFor="prof-name">Display name</label>
          <input
            id="prof-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            required
            data-autofocus
            />
        </div>

        <div className="field">
          <label htmlFor="prof-bio">Short bio</label>
          <textarea
            id="prof-bio"
            className="textarea"
            style={{ minHeight: 74 }}
            value={shortBio}
            onChange={(e) => setShortBio(e.target.value)}
            placeholder="A few things you love..."
          />
        </div>

        <div className="field">
          <label>Account email</label>
          <span className="field-hint">{profile.email}</span>
        </div>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div
          className="modal-footer"
          style={{ justifyContent: isLocalDemo ? 'space-between' : 'flex-end' }}
        >
          {isLocalDemo && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                resetDemoData();
                onClose();
              }}
            >
              <RotateCcw size={13} />
              Reset demo data
            </button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              Save profile
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
