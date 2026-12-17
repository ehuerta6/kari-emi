import type {
  EventRecord,
  MemberId,
  PreferenceRecord,
  ReviewRecord,
  SubjectKind,
  SubjectRecord,
  WishlistRecord,
} from '../../types/domain';

export type EditorState =
  | {
      kind: 'outing';
      existingEvent?: EventRecord;
      defaultSubjectId?: string;
      defaultSubjectName?: string;
      defaultPlaceId?: string;
      defaultTitle?: string;
      defaultDate?: string;
      defaultFiles?: File[];
    }
  | {
      kind: 'event';
      existing?: EventRecord;
      defaultStatus?: 'pending' | 'done';
      defaultPlaceId?: string;
      defaultTitle?: string;
    }
  | {
      kind: 'review';
      existing?: ReviewRecord;
      defaultAuthorId?: MemberId;
      defaultSubjectId?: string;
      defaultSubjectName?: string;
      defaultEventId?: string;
    }
  | {
      kind: 'preference';
      existing?: PreferenceRecord;
      defaultPersonId?: MemberId;
      defaultSubjectId?: string;
    }
  | {
      kind: 'wishlist';
      existing?: WishlistRecord;
      defaultRecipientId?: MemberId;
    }
  | {
      kind: 'subject';
      existing?: SubjectRecord;
      defaultKind?: SubjectKind;
      lockKind?: boolean;
      defaultParentPlaceId?: string;
      defaultName?: string;
    };
