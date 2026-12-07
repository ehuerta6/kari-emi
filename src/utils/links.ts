/**
 * Normalizes a user-entered URL into a safe http(s) href, or returns null if invalid.
 */
export function normalizeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Returns a short readable host label (e.g. "amazon.com") for a URL.
 */
export function formatUrlLabel(raw?: string): string {
  const safe = normalizeExternalUrl(raw);
  if (!safe) return 'Open link';
  try {
    return new URL(safe).hostname.replace(/^www\./i, '');
  } catch {
    return 'Open link';
  }
}

/**
 * Returns a clickable map href for a place location (direct link if URL, or Maps search if address).
 */
export function getLocationHref(location?: string): string | null {
  if (!location) return null;
  const trimmed = location.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    return normalizeExternalUrl(trimmed);
  }
  return `https://maps.google.com/?q=${encodeURIComponent(trimmed)}`;
}
