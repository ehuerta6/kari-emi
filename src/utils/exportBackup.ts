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
    >
  >;
  counts: {
    events: number;
    subjects: number;
    reviews: number;
    preferences: number;
    wishlist: number;
    tags: number;
    taxonomies: number;
  };
  data: {
    events: EventRecord[];
    subjects: SubjectRecord[];
    reviews: AppDataState['reviews'];
    preferences: AppDataState['preferences'];
    wishlist: AppDataState['wishlist'];
    tags: AppDataState['tags'];
    taxonomies: NonNullable<AppDataState['taxonomies']>;
  };
}

function stripTransientPhotoUrls(photos?: PhotoRecord[]): PhotoRecord[] | undefined {
  if (!photos || photos.length === 0) return photos;
  return photos.map(({ url: _url, ...rest }) => rest);
}

export function buildBackupPayload(
  data: AppDataState,
  profiles: Record<MemberId, MemberProfile>,
  exportedAt = new Date().toISOString()
): BackupPayload {
  const cleanProfiles: BackupPayload['profiles'] = {
    kari: {
      id: profiles.kari.id,
      name: profiles.kari.name,
      email: profiles.kari.email,
      shortBio: profiles.kari.shortBio,
      ...(profiles.kari.birthday ? { birthday: profiles.kari.birthday } : {}),
      ...(profiles.kari.phoneNumber ? { phoneNumber: profiles.kari.phoneNumber } : {}),
      ...(profiles.kari.accentColor ? { accentColor: profiles.kari.accentColor } : {}),
      ...(profiles.kari.bannerColor ? { bannerColor: profiles.kari.bannerColor } : {}),
    },
    emi: {
      id: profiles.emi.id,
      name: profiles.emi.name,
      email: profiles.emi.email,
      shortBio: profiles.emi.shortBio,
      ...(profiles.emi.birthday ? { birthday: profiles.emi.birthday } : {}),
      ...(profiles.emi.phoneNumber ? { phoneNumber: profiles.emi.phoneNumber } : {}),
      ...(profiles.emi.accentColor ? { accentColor: profiles.emi.accentColor } : {}),
      ...(profiles.emi.bannerColor ? { bannerColor: profiles.emi.bannerColor } : {}),
    },
  };

  const events = data.events.map((ev) => ({
    ...ev,
    ...(ev.photos ? { photos: stripTransientPhotoUrls(ev.photos) } : {}),
  }));
  const subjects = data.subjects.map((sub) => ({
    ...sub,
    ...(sub.photos ? { photos: stripTransientPhotoUrls(sub.photos) } : {}),
  }));
  const taxonomies = data.taxonomies ?? [];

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

export function downloadBackupJson(
  data: AppDataState,
  profiles: Record<MemberId, MemberProfile>
): string {
  const payload = buildBackupPayload(data, profiles);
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
