import {
  DEFAULT_TAXONOMIES,
  MEMBERS,
  type EventRecord,
  type GeocodeSource,
  type MemberId,
  type MemberProfile,
  type PhotoEntityType,
  type PhotoRecord,
  type PlaceLocation,
  type PreferenceCategory,
  type PreferenceRecord,
  type ReviewBucket,
  type ReviewRecord,
  type SubjectKind,
  type SubjectRecord,
  type TaxonomyGroupKey,
  type TaxonomyRecord,
  type TmdbMediaType,
  type TryStatus,
  type WishlistRecord,
  type WishlistStatus,
} from '../types/domain';
import { isValidCoordinates } from '../utils/coordinates';

export interface DbMemberRow {
  id: string;
  auth_user_id: string | null;
  name: string;
  email: string;
  short_bio: string | null;
  birthday?: string | null;
  phone_number?: string | null;
  avatar_url?: string | null;
  accent_color?: string | null;
  banner_style?: string | null;
}

export interface DbTaxonomyRow {
  id: string;
  group_key: string;
  slug: string;
  label: string;
  review_bucket: string | null;
  is_system: boolean | null;
  sort_order: number | null;
}

export interface DbPlaceLocationRow {
  id: string;
  subject_id: string;
  label: string | null;
  address: string;
  sort_order: number | null;
  lat?: number | null;
  lng?: number | null;
  geocode_source?: string | null;
  geocoded_address?: string | null;
}

export interface DbEntityPhotoRow {
  id: string;
  entity_type: string;
  entity_id: string;
  storage_path: string;
  caption: string | null;
  sort_order: number | null;
  created_by: string;
  created_at: string;
}

export interface DbSubjectRow {
  id: string;
  name: string;
  kind: string;
  try_status?: string | null;
  parent_place_id: string | null;
  location: string | null;
  tmdb_id: number | null;
  tmdb_media_type: string | null;
  release_year: number | null;
  poster_path: string | null;
  notes: string | null;
  date: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DbEventRow {
  id: string;
  title: string;
  status: string;
  date: string | null;
  starts_at: string | null;
  place_id: string | null;
  subject_id?: string | null;
  subject_name?: string | null;
  notes: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DbReviewRow {
  id: string;
  author_id: string;
  subject_name: string;
  subject_id: string | null;
  event_id: string | null;
  rating: number | string | null;
  text: string | null;
  date: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DbPreferenceRow {
  id: string;
  person_id: string;
  title: string;
  category: string | null;
  subject_id: string | null;
  subject_name: string | null;
  note: string | null;
  date: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DbWishlistRow {
  id: string;
  title: string;
  recipient_id: string;
  status: string;
  reserved_by: string | null;
  occasion: string | null;
  url: string | null;
  notes: string | null;
  date: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export function mapMemberProfiles(
  rows: DbMemberRow[],
  signedAvatarUrlMap?: Map<string, string>
): Record<MemberId, MemberProfile> {
  const remoteProfiles: Record<MemberId, MemberProfile> = {
    kari: { ...MEMBERS.kari },
    emi: { ...MEMBERS.emi },
  };
  for (const row of rows) {
    if (row.id === 'kari' || row.id === 'emi') {
      const memberId: MemberId = row.id;
      const rawAvatar = row.avatar_url ?? undefined;
      const resolvedAvatarUrl = rawAvatar
        ? rawAvatar.startsWith('avatar/')
          ? signedAvatarUrlMap?.get(rawAvatar)
          : rawAvatar
        : undefined;
      remoteProfiles[memberId] = {
        ...MEMBERS[memberId],
        id: memberId,
        name: row.name,
        email: row.email,
        shortBio: row.short_bio ?? '',
        birthday: row.birthday ?? undefined,
        phoneNumber: row.phone_number ?? undefined,
        avatarPath: rawAvatar,
        avatarUrl: resolvedAvatarUrl,
        accentColor: row.accent_color ?? MEMBERS[memberId].accentColor,
        bannerColor: row.banner_style ?? MEMBERS[memberId].bannerColor,
      };
    }
  }
  return remoteProfiles;
}

export function mapTaxonomies(rows: DbTaxonomyRow[] | null, hasError: boolean): TaxonomyRecord[] {
  if (hasError || !rows || rows.length === 0) return DEFAULT_TAXONOMIES;
  return rows.map((row) => ({
    id: row.id,
    groupKey: row.group_key as TaxonomyGroupKey,
    slug: row.slug,
    label: row.label,
    reviewBucket: (row.review_bucket as ReviewBucket | null) ?? undefined,
    isSystem: Boolean(row.is_system),
    sortOrder: Number(row.sort_order ?? 100),
  }));
}

export function mapLocationsBySubject(rows: DbPlaceLocationRow[]): Map<string, PlaceLocation[]> {
  const map = new Map<string, PlaceLocation[]>();
  for (const row of rows) {
    const list = map.get(row.subject_id) ?? [];
    list.push({
      id: row.id,
      label: row.label ?? undefined,
      address: row.address,
      sortOrder: Number(row.sort_order ?? list.length),
      ...(isValidCoordinates(row.lat, row.lng)
        ? {
            lat: row.lat,
            lng: row.lng as number,
            geocodeSource: (row.geocode_source ?? undefined) as GeocodeSource | undefined,
            geocodedAddress: row.geocoded_address ?? undefined,
          }
        : {}),
    });
    map.set(row.subject_id, list);
  }
  return map;
}

export function mapPhotosByEntity(
  rows: DbEntityPhotoRow[],
  signedUrlMap: Map<string, string>
): Map<string, PhotoRecord[]> {
  const map = new Map<string, PhotoRecord[]>();
  for (const row of rows) {
    const url = signedUrlMap.get(row.storage_path);
    const key = `${row.entity_type}:${row.entity_id}`;
    const list = map.get(key) ?? [];
    list.push({
      id: row.id,
      entityType: row.entity_type as PhotoEntityType,
      entityId: row.entity_id,
      storagePath: row.storage_path,
      url,
      caption: row.caption ?? undefined,
      sortOrder: Number(row.sort_order ?? list.length),
      createdBy: row.created_by as MemberId,
      createdAt: row.created_at,
    });
    map.set(key, list);
  }
  return map;
}

export function mapSubjectRows(
  rows: DbSubjectRow[],
  tagLookup: Map<string, string[]>,
  locationsBySubject: Map<string, PlaceLocation[]>,
  locationsComplete: boolean,
  photosByEntity: Map<string, PhotoRecord[]>
): SubjectRecord[] {
  return rows.map((s) => {
    const childLocations = locationsBySubject.get(s.id);
    const photos = photosByEntity.get(`subject:${s.id}`);
    return {
      id: s.id,
      name: s.name,
      kind: s.kind as SubjectKind,
      tryStatus: (s.try_status === 'want_to_try' ? 'want_to_try' : 'tried') as TryStatus,
      parentPlaceId: s.parent_place_id ?? undefined,
      location: childLocations?.[0]?.address ?? s.location ?? undefined,
      locations: s.kind === 'place' && locationsComplete ? childLocations ?? [] : undefined,
      tmdbId: s.tmdb_id !== null && s.tmdb_id !== undefined ? Number(s.tmdb_id) : undefined,
      tmdbMediaType: (s.tmdb_media_type as TmdbMediaType | null) ?? undefined,
      releaseYear:
        s.release_year !== null && s.release_year !== undefined
          ? Number(s.release_year)
          : undefined,
      posterPath: s.poster_path ?? undefined,
      notes: s.notes ?? undefined,
      date: s.date ?? undefined,
      photos: photos && photos.length > 0 ? photos : undefined,
      tagIds: tagLookup.get(`subject:${s.id}`) ?? [],
      createdBy: s.created_by as MemberId,
      updatedBy: s.updated_by as MemberId,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
    };
  });
}

export function mapEventRows(
  rows: DbEventRow[],
  tagLookup: Map<string, string[]>,
  photosByEntity: Map<string, PhotoRecord[]>
): EventRecord[] {
  return rows.map((e) => {
    const photos = photosByEntity.get(`event:${e.id}`);
    return {
      id: e.id,
      title: e.title,
      status: e.status as 'pending' | 'done',
      date: e.date ?? undefined,
      startsAt: e.starts_at ?? undefined,
      placeId: e.place_id ?? undefined,
      subjectId: e.subject_id ?? undefined,
      subjectName: e.subject_name ?? undefined,
      notes: e.notes ?? undefined,
      photos: photos && photos.length > 0 ? photos : undefined,
      tagIds: tagLookup.get(`event:${e.id}`) ?? [],
      createdBy: e.created_by as MemberId,
      updatedBy: e.updated_by as MemberId,
      createdAt: e.created_at,
      updatedAt: e.updated_at,
    };
  });
}

export function mapReviewRows(
  rows: DbReviewRow[],
  tagLookup: Map<string, string[]>
): ReviewRecord[] {
  return rows.map((r) => ({
    id: r.id,
    authorId: r.author_id as MemberId,
    subjectName: r.subject_name,
    subjectId: r.subject_id ?? undefined,
    eventId: r.event_id ?? undefined,
    rating: r.rating !== null && r.rating !== undefined ? Number(r.rating) : undefined,
    text: r.text ?? undefined,
    date: r.date,
    tagIds: tagLookup.get(`review:${r.id}`) ?? [],
    createdBy: r.created_by as MemberId,
    updatedBy: r.updated_by as MemberId,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function mapPreferenceRows(
  rows: DbPreferenceRow[],
  tagLookup: Map<string, string[]>
): PreferenceRecord[] {
  return rows.map((p) => ({
    id: p.id,
    personId: p.person_id as MemberId,
    title: p.title,
    category: (p.category as PreferenceCategory) ?? 'other',
    subjectId: p.subject_id ?? undefined,
    subjectName: p.subject_name ?? undefined,
    note: p.note ?? '',
    date: p.date ?? undefined,
    tagIds: tagLookup.get(`preference:${p.id}`) ?? [],
    createdBy: p.created_by as MemberId,
    updatedBy: p.updated_by as MemberId,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));
}

export function mapWishlistRows(
  rows: DbWishlistRow[],
  tagLookup: Map<string, string[]>
): WishlistRecord[] {
  return rows.map((w) => ({
    id: w.id,
    title: w.title,
    recipientId: w.recipient_id as MemberId,
    status: w.status as WishlistStatus,
    reservedBy: (w.reserved_by as MemberId) ?? undefined,
    occasion: w.occasion ?? undefined,
    url: w.url ?? undefined,
    notes: w.notes ?? undefined,
    date: w.date ?? undefined,
    tagIds: tagLookup.get(`wishlist:${w.id}`) ?? [],
    createdBy: w.created_by as MemberId,
    updatedBy: w.updated_by as MemberId,
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  }));
}
