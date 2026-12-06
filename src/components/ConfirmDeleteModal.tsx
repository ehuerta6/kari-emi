import React from 'react';
import { Modal } from './modals/Modal';

interface ConfirmDeleteModalProps {
  itemTitle: string;
  itemTypeLabel: string;
  detailMessage?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  itemTitle,
  itemTypeLabel,
  detailMessage,
  onCancel,
  onConfirm,
}) => {
  return (
    <Modal
      title={`Delete “${itemTitle}”?`}
      titleId="confirm-delete-title"
      maxWidth={440}
      onClose={onCancel}
    >
      <p style={{ margin: '0 0 8px', color: 'var(--ink-secondary)' }}>
        Only this <strong>{itemTypeLabel}</strong> card will be removed.
      </p>
      <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.88rem' }}>
        {detailMessage ??
          'Other linked cards will stay untouched, and only links pointing to this card will be cleared.'}
      </p>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} autoFocus>
          Yes, delete
        </button>
      </div>
    </Modal>
  );
};
