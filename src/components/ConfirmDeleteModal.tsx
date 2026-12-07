import React, { useState } from 'react';
import { Modal } from './modals/Modal';

interface ConfirmDeleteModalProps {
  itemTitle: string;
  itemTypeLabel: string;
  detailMessage?: string;
  onCancel: () => void;
  onConfirm: () => Promise<boolean>;
  onDeleted: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  itemTitle,
  itemTypeLabel,
  detailMessage,
  onCancel,
  onConfirm,
  onDeleted,
}) => {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(false);

  const confirm = async () => {
    if (deleting) return;
    setDeleting(true);
    setError(false);
    try {
      if (await onConfirm()) onDeleted();
      else setError(true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      title={`Delete “${itemTitle}”?`}
      titleId="confirm-delete-title"
      maxWidth={440}
      onClose={() => { if (!deleting) onCancel(); }}
    >
      <p style={{ margin: '0 0 8px', color: 'var(--color-ink-secondary)' }}>
        Only this <strong>{itemTypeLabel}</strong> card will be removed.
      </p>
      <p style={{ margin: 0, color: 'var(--color-ink-muted)', fontSize: '0.88rem' }}>
        {detailMessage ??
          'Other linked cards will stay untouched, and only links pointing to this card will be cleared.'}
      </p>

      {error && <p className="form-error" role="alert">Could not delete this card. Try again.</p>}

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel} data-autofocus disabled={deleting}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={deleting}>
          Yes, delete
        </button>
      </div>
    </Modal>
  );
};
