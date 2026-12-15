import type { GeocodeSource } from '../types/domain';
import { isValidCoordinates, type Coordinates } from '../utils/coordinates';
import { supabase } from './supabase';

export interface GeocodeResult extends Coordinates {
  source: GeocodeSource;
}

/** Nominatim allows at most one request per second for the whole app. */
export const GEOCODE_SPACING_MS = 1100;

export type GeocodeOutcome = GeocodeResult | { notFound: true } | { unavailable: true };

export async function geocodeAddress(address: string, signal?: AbortSignal): Promise<GeocodeOutcome> {
  const clean = address.trim();
  if (clean.length < 3) return { notFound: true };
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (supabase) {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session) return { unavailable: true };
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(clean)}`, { headers, signal });
    if (!res.ok) return { unavailable: true };
    const payload = (await res.json()) as { found?: boolean; lat?: number; lng?: number; source?: string };
    if (payload.found && isValidCoordinates(payload.lat, payload.lng)) {
      return { lat: payload.lat, lng: payload.lng as number, source: payload.source === 'link' ? 'link' : 'nominatim' };
    }
    return { notFound: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return { unavailable: true };
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let lastGeocodeAt = 0;
let geocodeQueue: Promise<unknown> = Promise.resolve();

/**
 * Runs geocoder lookups one at a time with at least GEOCODE_SPACING_MS between them,
 * across the whole page session.
 */
export function geocodeSequentially(address: string): Promise<GeocodeOutcome> {
  const run = async () => {
    const wait = lastGeocodeAt + GEOCODE_SPACING_MS - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      return await geocodeAddress(address);
    } finally {
      // Measure spacing from when the lookup finished (the server may retry once).
      lastGeocodeAt = Date.now();
    }
  };
  const next = geocodeQueue.then(run, run);
  geocodeQueue = next.catch(() => undefined);
  return next;
}
