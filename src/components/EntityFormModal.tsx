import React, { useState } from 'react';
import type { ContentType } from '../types/domain';
import { useStore } from '../data/store';
import { Modal } from './modals/Modal';
import { EventForm } from './modals/EventForm';
import { OutingLogForm } from './modals/OutingLogForm';
import { ReviewForm } from './modals/ReviewForm';
import { PreferenceForm } from './modals/PreferenceForm';
import { WishlistForm } from './modals/WishlistForm';
import { SubjectForm } from './modals/SubjectForm';
import type { EditorState } from './modals/types';

export type { EditorState } from './modals/types';
export { TagsManagerModal } from './modals/TagsManagerModal';

interface EntityFormModalProps {
  editor: EditorState;
  onSwitchEditor?: (next: EditorState) => void;
  onToast?: (
    message: string,
    onUndo?: () => Promise<boolean>,
    action?: { label: string; onClick: () => void }
  ) => void;
  onClose: () => void;
}

const MODAL_TITLES: Record<ContentType, { create: string; edit: string }> = {
  event: { create: 'New event', edit: 'Edit event' },
  review: { create: 'New review', edit: 'Edit review' },
  preference: { create: 'New preference', edit: 'Edit preference' },
  wishlist: { create: 'New wishlist item', edit: 'Edit wishlist item' },
  subject: { create: 'New item', edit: 'Edit item' },
};

export const EntityFormModal: React.FC<EntityFormModalProps> = ({
  editor,
  onSwitchEditor,
  onToast,
  onClose,
}) => {
  const { getSubjectTypeLabel } = useStore();
  const [savingOuting, setSavingOuting] = useState(false);

  let title = 'Log memory';
  let maxWidth = 530;

  if (editor.kind === 'outing') {
    title = editor.existingEvent ? `Add items & reviews — ${editor.existingEvent.title}` : 'Log memory';
    maxWidth = 600;
  } else {
    const isEditing = Boolean(editor.existing);
    title = isEditing ? MODAL_TITLES[editor.kind].edit : MODAL_TITLES[editor.kind].create;
    if (editor.kind === 'event' && !isEditing) {
      title = editor.defaultStatus === 'done' ? 'Log memory' : 'New plan';
    }
    if (editor.kind === 'subject' && editor.lockKind) {
      const kindSlug = editor.existing?.kind ?? editor.defaultKind ?? 'place';
      const label = getSubjectTypeLabel(kindSlug).toLowerCase();
      title = isEditing ? `Edit ${label}` : `New ${label}`;
    }
  }

  return (
    <Modal
      title={title}
      titleId="entity-modal-title"
      maxWidth={maxWidth}
      onClose={onClose}
      dismissDisabled={savingOuting}
    >
      {editor.kind === 'outing' && (
        <OutingLogForm
          key={editor.existingEvent?.id ?? editor.defaultSubjectId ?? editor.defaultPlaceId ?? editor.defaultDate ?? 'new-memory'}
          existingEvent={editor.existingEvent}
          defaultSubjectId={editor.defaultSubjectId}
          defaultSubjectName={editor.defaultSubjectName}
          defaultPlaceId={editor.defaultPlaceId}
          defaultTitle={editor.defaultTitle}
          defaultDate={editor.defaultDate}
          defaultFiles={editor.defaultFiles}
          onClose={onClose}
          onSavingChange={setSavingOuting}
        />
      )}
      {editor.kind === 'event' && (
        <EventForm
          key={editor.existing?.id ?? 'new-event'}
          existing={editor.existing}
          defaultStatus={editor.defaultStatus}
          defaultPlaceId={editor.defaultPlaceId}
          defaultTitle={editor.defaultTitle}
          onClose={onClose}
        />
      )}
      {editor.kind === 'review' && (
        <ReviewForm
          key={editor.existing?.id ?? 'new-review'}
          existing={editor.existing}
          defaultAuthorId={editor.defaultAuthorId}
          defaultSubjectId={editor.defaultSubjectId}
          defaultSubjectName={editor.defaultSubjectName}
          defaultEventId={editor.defaultEventId}
          onEditExisting={
            onSwitchEditor
              ? (existingReview) => onSwitchEditor({ kind: 'review', existing: existingReview })
              : undefined
          }
          onToast={onToast}
          onClose={onClose}
        />
      )}
      {editor.kind === 'preference' && (
        <PreferenceForm
          key={editor.existing?.id ?? 'new-pref'}
          existing={editor.existing}
          defaultPersonId={editor.defaultPersonId}
          defaultSubjectId={editor.defaultSubjectId}
          onClose={onClose}
        />
      )}
      {editor.kind === 'wishlist' && (
        <WishlistForm
          key={editor.existing?.id ?? 'new-wish'}
          existing={editor.existing}
          defaultRecipientId={editor.defaultRecipientId}
          onClose={onClose}
        />
      )}
      {editor.kind === 'subject' && (
        <SubjectForm
          key={editor.existing?.id ?? 'new-subject'}
          existing={editor.existing}
          defaultKind={editor.defaultKind}
          lockKind={editor.lockKind}
          defaultParentPlaceId={editor.defaultParentPlaceId}
          defaultName={editor.defaultName}
          onClose={onClose}
        />
      )}
    </Modal>
  );
};
