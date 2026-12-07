export type MemberId = 'kari' | 'emi';

export interface MemberProfile {
  id: MemberId;
  name: string;
  email: string;
  shortBio: string;
}

export type ContentType = 'event' | 'review' | 'preference' | 'wishlist' | 'subject';

export type SubjectKind = 'place' | 'menu_item' | 'movie' | 'activity' | 'other';

export interface BaseCard {
  id: string;
  /** Editable calendar date YYYY-MM-DD (all-day safe, defaults to local today) */
  date: string;
  tagIds: string[];
  createdBy: MemberId;
  updatedBy: MemberId;
  /** Immutable system creation timestamp (ISO 8601) */
  createdAt: string;
  /** System last-modified timestamp (ISO 8601) */
  updatedAt: string;
}

export interface EventRecord extends BaseCard {
  title: string;
  status: 'pending' | 'done';
  /** Optional UTC instant (ISO-8601) for timed events; rendered in viewer's device timezone */
  startsAt?: string;
  /** Optional link to a reusable Subject (typically kind === 'place') */
  placeId?: string;
  notes?: string;
}

export interface SubjectRecord extends BaseCard {
  name: string;
  kind: SubjectKind;
  /** Optional parent place when kind === 'menu_item' */
  parentPlaceId?: string;
  /** Optional address, neighborhood, or map URL for places */
  location?: string;
  notes?: string;
}

export interface ReviewRecord extends BaseCard {
  authorId: MemberId;
  /** Required subject name; remains visible even if linked subject is deleted */
  subjectName: string;
  /** Optional link to reusable Subject */
  subjectId?: string;
  /** Optional link to Event */
  eventId?: string;
  /** Optional rating from 1 to 5 in 0.5 increments */
  rating?: number;
  /** Optional review text */
  text?: string;
}

export interface PreferenceRecord extends BaseCard {
  /** The person this preference describes (distinct from createdBy) */
  personId: MemberId;
  title: string;
  subjectId?: string;
  subjectName?: string;
  note: string;
}

export interface WishlistRecord extends BaseCard {
  title: string;
  recipientId: MemberId;
  status: 'pending' | 'acquired';
  occasion?: string;
  /** Optional product or store link */
  url?: string;
  notes?: string;
}

export interface TagRecord {
  id: string;
  name: string;
}

export interface AppDataState {
  events: EventRecord[];
  subjects: SubjectRecord[];
  reviews: ReviewRecord[];
  preferences: PreferenceRecord[];
  wishlist: WishlistRecord[];
  tags: TagRecord[];
  profiles?: Record<MemberId, MemberProfile>;
}

export const MEMBERS: Record<MemberId, MemberProfile> = {
  kari: {
    id: 'kari',
    name: 'Kari',
    email: 'kari@kariemi.app',
    shortBio: 'Iced matcha, indie films, and slow Sunday afternoons.',
  },
  emi: {
    id: 'emi',
    name: 'Emi',
    email: 'emi@kariemi.app',
    shortBio: 'Late-night tacos, quiet coffee shops, and board games.',
  },
};

export const SUBJECT_KIND_LABELS: Record<SubjectKind, string> = {
  place: 'Place',
  menu_item: 'Menu item',
  movie: 'Movie / Show',
  activity: 'Activity',
  other: 'Other',
};
