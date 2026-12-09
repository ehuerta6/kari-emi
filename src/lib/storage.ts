import type { PhotoEntityType } from '../types/domain';
import { isLocalDemoMode, supabase } from './supabase';

export const PHOTO_BUCKET = 'kari-emi-photos';
export const MAX_ENTITY_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const SIGNED_URL_CHUNK_SIZE = 100;
const UPLOAD_MAX_DIMENSION = 1600;
const UPLOAD_JPEG_QUALITY = 0.82;
const LOCAL_DEMO_MAX_DIMENSION = 1200;
const LOCAL_DEMO_JPEG_QUALITY = 0.78;

function getExtension(file: File): string {
  switch (file.type) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      return 'jpg';
  }
}

export function validatePhotoFile(file: File): string | null {
  if (!ALLOWED_PHOTO_MIME_TYPES.has(file.type)) {
    return 'Please choose a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size === 0) {
    return 'Selected photo file is empty.';
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return 'Photos must be 5 MB or smaller.';
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read photo file.'));
    };
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.readAsDataURL(file);
  });
}

async function compressPhotoForUpload(file: File): Promise<File> {
  if (
    file.type === 'image/gif' ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<File>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = Math.max(img.width || 1, img.height || 1);
          const scale = Math.min(1, UPLOAD_MAX_DIMENSION / maxSide);
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx || typeof canvas.toBlob !== 'function') {
            resolve(file);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (!blob || blob.size === 0 || blob.size >= file.size) {
                resolve(file);
                return;
              }
              const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
              resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
            },
            'image/jpeg',
            UPLOAD_JPEG_QUALITY
          );
        } catch {
          resolve(file);
        }
      };
      img.onerror = () => resolve(file);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function compressDemoPhotoToDataUrl(file: File): Promise<string> {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (file.type === 'image/gif' || typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(
          1,
          LOCAL_DEMO_MAX_DIMENSION / Math.max(img.width || 1, img.height || 1)
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', LOCAL_DEMO_JPEG_QUALITY);
        resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export function getEntityPhotoPath(
  entityType: PhotoEntityType,
  entityId: string,
  photoId: string,
  file: File
): string {
  return `${entityType}/${entityId}/${photoId}.${getExtension(file)}`;
}

export async function discardProfileAvatarFile(storagePath: string): Promise<void> {
  try {
    await supabase?.storage.from(PHOTO_BUCKET).remove([storagePath]);
  } catch {
    // Cleanup should not obscure the profile save error.
  }
}

export async function uploadProfileAvatarFile(
  memberId: string,
  file: File
): Promise<{ storagePath: string; url: string } | { error: string }> {
  const validationError = validatePhotoFile(file);
  if (validationError) return { error: validationError };

  if (supabase) {
    const preparedFile = await compressPhotoForUpload(file);
    const storagePath = `avatar/${memberId}/${crypto.randomUUID()}.${getExtension(preparedFile)}`;
    const bucket = supabase.storage.from(PHOTO_BUCKET);
    try {
      const { error: uploadError } = await bucket.upload(storagePath, preparedFile, {
        contentType: preparedFile.type,
        cacheControl: '3600',
        upsert: false,
      });
      if (!uploadError) {
        const { data, error } = await bucket.createSignedUrl(storagePath, 3600);
        if (!error && data?.signedUrl) return { storagePath, url: data.signedUrl };
      }
    } catch {
      // The upload may have finished before the connection dropped.
    }
    void discardProfileAvatarFile(storagePath);
    return { error: 'Could not save your photo. Check your connection and try again.' };
  }

  if (isLocalDemoMode) {
    try {
      const url = await compressDemoPhotoToDataUrl(file);
      return { storagePath: url, url };
    } catch {
      return { error: 'Could not read that image file.' };
    }
  }

  return { error: 'Photo storage is not configured.' };
}

export async function uploadEntityPhotoFile(
  storagePath: string,
  file: File
): Promise<{ url?: string } | { error: string }> {
  if (supabase) {
    const preparedFile = await compressPhotoForUpload(file);
    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(storagePath, preparedFile, {
        contentType: preparedFile.type,
        cacheControl: '3600',
        upsert: false,
      });
    if (uploadError) {
      return { error: 'Could not upload photo. Check your connection and try again.' };
    }
    const { data: signed } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(storagePath, 3600);
    return { url: signed?.signedUrl };
  }

  if (isLocalDemoMode) {
    try {
      const url = await compressDemoPhotoToDataUrl(file);
      return { url };
    } catch {
      return { error: 'Could not read that image file.' };
    }
  }

  return { error: 'Photo storage is not configured.' };
}

export async function createSignedPhotoUrlMap(
  storagePaths: string[]
): Promise<{ urls: Map<string, string>; hadError: boolean }> {
  const urls = new Map<string, string>();
  if (!supabase || storagePaths.length === 0) return { urls, hadError: false };

  let hadError = false;
  const uniquePaths = Array.from(new Set(storagePaths.filter(Boolean)));
  for (let i = 0; i < uniquePaths.length; i += SIGNED_URL_CHUNK_SIZE) {
    const chunk = uniquePaths.slice(i, i + SIGNED_URL_CHUNK_SIZE);
    const { data, error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(chunk, 3600);
    if (error || !data) {
      hadError = true;
      continue;
    }

    for (const item of data) {
      if (!item.error && item.path && item.signedUrl) {
        urls.set(item.path, item.signedUrl);
      } else if (item.error) {
        hadError = true;
      }
    }
  }
  return { urls, hadError };
}

export async function cleanupPendingPhotoDeletions(): Promise<void> {
  if (!supabase) return;
  try {
    const { data: pending, error: readError } = await supabase
      .from('pending_photo_deletions')
      .select('storage_path')
      .order('queued_at')
      .limit(100);
    if (readError || !pending?.length) return;

    const paths = pending.map(({ storage_path }) => storage_path as string);
    const { error: removalError } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
    if (removalError) return;
    await supabase.from('pending_photo_deletions').delete().in('storage_path', paths);
  } catch {
    // Pending deletions remain in the database for another attempt.
  }
}
