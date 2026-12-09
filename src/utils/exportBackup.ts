import type {
  AppDataState,
  EventRecord,
  MemberId,
  MemberProfile,
  PhotoRecord,
  SubjectRecord,
} from '../types/domain';
import { getTodayLocalDate } from './dates';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  profiles: Record<
    MemberId,
    Pick<
      MemberProfile,
      'id' | 'name' | 'email' | 'shortBio' | 'birthday' | 'phoneNumber' | 'accentColor' | 'bannerColor'
    > & { avatar?: string }
  >;
  counts: {
    events: number;
    subjects: number;
    reviews: number;
    preferences: number;
    wishlist: number;
    tags: number;
    taxonomies: number;
    photos: number;
    avatars: number;
  };
  data: {
    events: Array<Omit<EventRecord, 'photos'> & { photos?: PortablePhotoRecord[] }>;
    subjects: Array<Omit<SubjectRecord, 'photos'> & { photos?: PortablePhotoRecord[] }>;
    reviews: AppDataState['reviews'];
    preferences: AppDataState['preferences'];
    wishlist: AppDataState['wishlist'];
    tags: AppDataState['tags'];
    taxonomies: NonNullable<AppDataState['taxonomies']>;
  };
}

type PortablePhotoRecord = Omit<PhotoRecord, 'url' | 'storagePath'> & { dataUrl: string };

const IMAGE_EXPORT_ERROR = 'Could not include one or more photos in the backup.';

async function imageUrlToDataUrl(url?: string): Promise<string> {
  if (!url) throw new Error(IMAGE_EXPORT_ERROR);
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(url)) return url;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(IMAGE_EXPORT_ERROR);
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) throw new Error(IMAGE_EXPORT_ERROR);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return `data:${blob.type};base64,${btoa(binary)}`;
  } catch {
    throw new Error(IMAGE_EXPORT_ERROR);
  }
}

async function serializePhotos(photos?: PhotoRecord[]): Promise<PortablePhotoRecord[] | undefined> {
  if (!photos?.length) return photos ? [] : undefined;
  return Promise.all(
    photos.map(async ({ url, storagePath: _storagePath, ...photo }) => ({
      ...photo,
      dataUrl: await imageUrlToDataUrl(url),
    }))
  );
}

export async function buildBackupPayload(
  data: AppDataState,
  profiles: Record<MemberId, MemberProfile>,
  exportedAt = new Date().toISOString()
): Promise<BackupPayload> {
  const cleanProfile = async (
    profile: MemberProfile
  ): Promise<BackupPayload['profiles'][MemberId]> => {
    const avatarUrl =
      profile.avatarUrl ??
      (profile.avatarPath?.startsWith('data:image/') ? profile.avatarPath : undefined);
    const avatar = avatarUrl ? await imageUrlToDataUrl(avatarUrl) : undefined;
    if (profile.avatarPath && !avatar) throw new Error(IMAGE_EXPORT_ERROR);
    return {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      shortBio: profile.shortBio,
      ...(profile.birthday ? { birthday: profile.birthday } : {}),
      ...(profile.phoneNumber ? { phoneNumber: profile.phoneNumber } : {}),
      ...(profile.accentColor ? { accentColor: profile.accentColor } : {}),
      ...(profile.bannerColor ? { bannerColor: profile.bannerColor } : {}),
      ...(avatar ? { avatar } : {}),
    };
  };

  const [kari, emi, events, subjects] = await Promise.all([
    cleanProfile(profiles.kari),
    cleanProfile(profiles.emi),
    Promise.all(data.events.map(async ({ photos, ...event }) => ({
      ...event,
      ...(photos ? { photos: (await serializePhotos(photos)) ?? [] } : {}),
    }))),
    Promise.all(data.subjects.map(async ({ photos, ...subject }) => ({
      ...subject,
      ...(photos ? { photos: (await serializePhotos(photos)) ?? [] } : {}),
    }))),
  ]);

  const cleanProfiles: BackupPayload['profiles'] = { kari, emi };
  const taxonomies = data.taxonomies ?? [];
  const photoCount = [...events, ...subjects].reduce(
    (count, entity) => count + (entity.photos?.length ?? 0),
    0
  );
  const avatarCount = Number(Boolean(kari.avatar)) + Number(Boolean(emi.avatar));

  return {
    version: 1,
    exportedAt,
    profiles: cleanProfiles,
    counts: {
      events: events.length,
      subjects: subjects.length,
      reviews: data.reviews.length,
      preferences: data.preferences.length,
      wishlist: data.wishlist.length,
      tags: data.tags.length,
      taxonomies: taxonomies.length,
      photos: photoCount,
      avatars: avatarCount,
    },
    data: {
      events,
      subjects,
      reviews: data.reviews,
      preferences: data.preferences,
      wishlist: data.wishlist,
      tags: data.tags,
      taxonomies,
    },
  };
}

export async function downloadBackupJson(
  data: AppDataState,
  profiles: Record<MemberId, MemberProfile>
): Promise<string> {
  const payload = await buildBackupPayload(data, profiles);
  const filename = `kari-emi-backup-${getTodayLocalDate()}.json`;
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
  return filename;
}
