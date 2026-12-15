export type MemberId = 'kari' | 'emi';

export interface MemberProfile {
  id: MemberId;
  name: string;
  email: string;
  shortBio: string;
  birthday?: string;
  phoneNumber?: string;
  /** Resolved display URL (signed URL or data URL) for custom avatar photo */
  avatarUrl?: string;
  /** Raw storage path or data URL persisted in members.avatar_url */
  avatarPath?: string;
  /** Custom hex personal accent color (#rrggbb) */
  accentColor?: string;
  /** Custom hex profile card banner color (#rrggbb) */
  bannerColor?: string;
}

export type ContentType = 'event' | 'review' | 'preference' | 'wishlist' | 'subject';

/** Extensible slug (built-ins: 'place' | 'menu_item' | 'movie' | 'activity' | 'other', plus custom types) */
export type SubjectKind = string;

/** Extensible slug (built-ins: 'food' | 'coffee' | 'gifts' | 'sizes' | 'avoid' | 'other', plus custom categories) */
export type PreferenceCategory = string;

export type ReviewBucket = 'food' | 'movies' | 'places' | 'other';

export type TaxonomyGroupKey = 'subject_kind' | 'preference_category';

export interface TaxonomyRecord {
  id: string;
  groupKey: TaxonomyGroupKey;
  slug: string;
  label: string;
  reviewBucket?: ReviewBucket;
  isSystem?: boolean;
  sortOrder: number;
}

export type WishlistStatus = 'pending' | 'reserved' | 'acquired';

export type TryStatus = 'tried' | 'want_to_try';

export type PhotoEntityType = 'event' | 'subject';

export interface PhotoRecord {
  id: string;
  entityType: PhotoEntityType;
  entityId: string;
  storagePath: string;
  /** Signed URL (Supabase Storage) or compressed data URL (local demo mode) */
  url?: string;
  caption?: string;
  sortOrder: number;
  createdBy: MemberId;
  createdAt: string;
}

export interface BaseCard {
  id: string;
  /** Optional editable calendar date YYYY-MM-DD (used by chronological cards) */
  date?: string;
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
  /** Optional for pending ideas ("Someday"); required for done memories */
  date?: string;
  /** Optional UTC instant (ISO-8601) for timed events; rendered in viewer's device timezone */
  startsAt?: string;
  /** Optional link to a reusable Subject (typically kind === 'place') */
  placeId?: string;
  itemIds?: string[];
  /** Optional featured item, independent of where the outing took place. */
  subjectId?: string;
  subjectName?: string;
  notes?: string;
  /** Up to 3 photos attached to this event */
  photos?: PhotoRecord[];
}

export type TmdbMediaType = 'movie' | 'tv';

export type GeocodeSource = 'nominatim' | 'google' | 'link' | 'manual';

export interface PlaceLocation {
  id: string;
  label?: string;
  address: string;
  sortOrder: number;
  /** Map pin coordinates; absent when the address hasn't been located yet */
  lat?: number;
  lng?: number;
  geocodeSource?: GeocodeSource;
  /** The address text the coordinates were found for */
  geocodedAddress?: string;
}

export interface SubjectRecord extends BaseCard {
  name: string;
  kind: SubjectKind;
  /** Explicit watchlist / want-to-try status (defaults to 'tried') */
  tryStatus?: TryStatus;
  /** Optional parent place when kind === 'menu_item' */
  parentPlaceId?: string;
  /** Primary address, neighborhood, or map URL for places (kept in sync with locations[0]) */
  location?: string;
  /** Relational child locations (multiple branches/addresses) for places */
  locations?: PlaceLocation[];
  /** Optional TMDB link & display metadata for movies / TV shows */
  tmdbId?: number;
  tmdbMediaType?: TmdbMediaType;
  releaseYear?: number;
  posterPath?: string;
  notes?: string;
  /** Up to 3 photos attached to this subject */
  photos?: PhotoRecord[];
}

export interface ReviewRecord extends BaseCard {
  date: string;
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
  category?: PreferenceCategory;
  subjectId?: string;
  subjectName?: string;
  note: string;
}

export interface WishlistRecord extends BaseCard {
  title: string;
  recipientId: MemberId;
  status: WishlistStatus;
  /** Member who discreetly reserved this gift (hidden from the recipient) */
  reservedBy?: MemberId;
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
  taxonomies?: TaxonomyRecord[];
  profiles?: Record<MemberId, MemberProfile>;
}

export const MEMBERS: Record<MemberId, MemberProfile> = {
  kari: {
    id: 'kari',
    name: 'Kari',
    email: 'kari@kariemi.app',
    shortBio: '',
    accentColor: '#80614c',
    bannerColor: '#e4d3c3',
  },
  emi: {
    id: 'emi',
    name: 'Emi',
    email: 'emi@kariemi.app',
    shortBio: '',
    accentColor: '#46698a',
    bannerColor: '#cadbea',
  },
};

export const DEFAULT_TAXONOMIES: TaxonomyRecord[] = [
  { id: 'tax-sub-place', groupKey: 'subject_kind', slug: 'place', label: 'Place', reviewBucket: 'places', isSystem: true, sortOrder: 10 },
  { id: 'tax-sub-menu-item', groupKey: 'subject_kind', slug: 'menu_item', label: 'Menu item', reviewBucket: 'food', isSystem: true, sortOrder: 20 },
  { id: 'tax-sub-movie', groupKey: 'subject_kind', slug: 'movie', label: 'Movie / Show', reviewBucket: 'movies', isSystem: false, sortOrder: 30 },
  { id: 'tax-sub-activity', groupKey: 'subject_kind', slug: 'activity', label: 'Activity', reviewBucket: 'other', isSystem: false, sortOrder: 40 },
  { id: 'tax-sub-other', groupKey: 'subject_kind', slug: 'other', label: 'Other', reviewBucket: 'other', isSystem: true, sortOrder: 999 },
  { id: 'tax-pref-food', groupKey: 'preference_category', slug: 'food', label: 'Food', isSystem: false, sortOrder: 10 },
  { id: 'tax-pref-coffee', groupKey: 'preference_category', slug: 'coffee', label: 'Coffee & Drinks', isSystem: false, sortOrder: 20 },
  { id: 'tax-pref-gifts', groupKey: 'preference_category', slug: 'gifts', label: 'Gifts', isSystem: false, sortOrder: 30 },
  { id: 'tax-pref-sizes', groupKey: 'preference_category', slug: 'sizes', label: 'Sizes', isSystem: false, sortOrder: 40 },
  { id: 'tax-pref-avoid', groupKey: 'preference_category', slug: 'avoid', label: 'Avoid / Allergies', isSystem: false, sortOrder: 50 },
  { id: 'tax-pref-other', groupKey: 'preference_category', slug: 'other', label: 'Other', isSystem: true, sortOrder: 999 },
];

export const SUBJECT_KIND_LABELS: Record<string, string> = {
  place: 'Place',
  menu_item: 'Menu item',
  movie: 'Movie / Show',
  activity: 'Activity',
  other: 'Other',
};

export const PREFERENCE_CATEGORY_LABELS: Record<string, string> = {
  food: 'Food',
  coffee: 'Coffee & Drinks',
  gifts: 'Gifts',
  sizes: 'Sizes',
  avoid: 'Avoid / Allergies',
  other: 'Other',
};
