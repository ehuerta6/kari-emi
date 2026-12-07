import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import type { MemberId, WishlistRecord, WishlistStatus } from '../../types/domain';
import { TagsPickerField } from './TagsPickerField';

interface WishlistFormProps {
  existing?: WishlistRecord;
  defaultRecipientId?: MemberId;
  onClose: () => void;
}

export const WishlistForm: React.FC<WishlistFormProps> = ({
  existing,
  defaultRecipientId = 'kari',
  onClose,
}) => {
  const { profiles, currentUserId, createWishlist, updateWishlist } = useStore();
  const [title, setTitle] = useState(existing?.title ?? '');
  const [recipientId, setRecipientId] = useState<MemberId>(
    existing?.recipientId ?? defaultRecipientId
  );
  const [status, setStatus] = useState<WishlistStatus>(existing?.status ?? 'pending');
  const [occasion, setOccasion] = useState(existing?.occasion ?? '');
  const [url, setUrl] = useState(existing?.url ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(
      existing &&
        (existing.status !== 'pending' ||
          existing.occasion ||
          existing.notes ||
          existing.tagIds.length > 0)
    )
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isRecipientViewing = currentUserId === recipientId;

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!title.trim()) {
      setError('Add a title for this wishlist item.');
      return;
    }
    const payload = {
      title: title.trim(),
      recipientId,
      status,
      reservedBy:
        status === 'reserved'
          ? (existing?.reservedBy ?? currentUserId ?? undefined)
          : undefined,
      occasion: occasion.trim() || undefined,
      url: url.trim() || undefined,
      notes: notes.trim() || undefined,
      tagIds,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updateWishlist(existing.id, payload)
        : await createWishlist(payload);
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
      <div className="field">
        <label htmlFor="wish-title">Item *</label>
        <input
          id="wish-title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Handmade ceramic mug"
          required
          data-autofocus
        />
      </div>

      <div className="form-row-2">
        <div className="field">
          <label htmlFor="wish-recipient">For *</label>
          <select
            id="wish-recipient"
            className="select"
            value={recipientId}
            onChange={(e) => setRecipientId(e.target.value as MemberId)}
          >
            <option value="kari">{profiles.kari.name}</option>
            <option value="emi">{profiles.emi.name}</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="wish-url">Link (optional)</label>
          <input
            id="wish-url"
            type="url"
            className="input"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>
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
          {showMore ? 'Hide details' : 'More details (occasion, status, notes, tags)'}
        </button>
      </div>

      {showMore && (
        <>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="wish-status">Status</label>
              <select
                id="wish-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as WishlistStatus)}
              >
                <option value="pending">Pending</option>
                {!isRecipientViewing && (
                  <option value="reserved">Reserved (hidden from {profiles[recipientId].name})</option>
                )}
                <option value="acquired">Acquired</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="wish-occasion">Occasion (optional)</label>
              <input
                id="wish-occasion"
                className="input"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                placeholder="Birthday, anniversary, anytime..."
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="wish-notes">Notes (optional)</label>
            <textarea
              id="wish-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Size, color, store, or helpful hints..."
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
            {existing ? 'Save changes' : 'Save item'}
          </button>
        </div>
      </div>
    </form>
  );
};
