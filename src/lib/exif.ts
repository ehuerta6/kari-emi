import exifr from 'exifr';

function toLocalIsoDate(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  if (year < 1990 || year > 2100) return null;
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Extracts the capture date (YYYY-MM-DD) from a photo's EXIF metadata
 * (DateTimeOriginal or CreateDate), falling back to File.lastModified.
 */
export async function extractPhotoDate(
  file: File
): Promise<{ date: string; fromExif: boolean } | null> {
  try {
    const parsed = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
    const raw = parsed?.DateTimeOriginal ?? parsed?.CreateDate;
    if (raw instanceof Date) {
      const iso = toLocalIsoDate(raw);
      if (iso) return { date: iso, fromExif: true };
    } else if (typeof raw === 'string') {
      const normalized = raw.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
      const iso = toLocalIsoDate(new Date(normalized));
      if (iso) return { date: iso, fromExif: true };
    }
  } catch {
    // Non-EXIF images (PNG, WebP, screenshots) fall through cleanly.
  }

  if (Number.isFinite(file.lastModified) && file.lastModified > 0) {
    const iso = toLocalIsoDate(new Date(file.lastModified));
    if (iso) return { date: iso, fromExif: false };
  }
  return null;
}

/**
 * Returns the earliest capture date across a batch of photos, preferring EXIF dates.
 */
export async function extractEarliestPhotoDate(
  files: File[]
): Promise<{ date: string; fromExif: boolean } | null> {
  if (files.length === 0) return null;
  const results = await Promise.all(files.map((file) => extractPhotoDate(file)));
  const valid = results.filter((r): r is { date: string; fromExif: boolean } => r !== null);
  if (valid.length === 0) return null;
  const exifOnly = valid.filter((r) => r.fromExif);
  const pool = exifOnly.length > 0 ? exifOnly : valid;
  pool.sort((a, b) => a.date.localeCompare(b.date));
  return pool[0];
}
