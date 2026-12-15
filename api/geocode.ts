import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyMember } from './_memberAuth';
import { parseCoordinatesFromMapLink } from '../src/utils/coordinates';

/**
 * Address -> coordinates for the Places map, via OpenStreetMap's Nominatim.
 *
 * Nominatim usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 * max 1 request/second for the whole app, identifying User-Agent, no autocomplete,
 * no bulk jobs. The client only calls this when a place's address is new or changed,
 * one address at a time, so we stay far below the limit.
 */

interface NominatimResult {
  lat?: string;
  lon?: string;
  display_name?: string;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const MAX_ADDRESS_LENGTH = 300;
/**
 * Only match addresses in these countries (ISO codes, comma separated) so vague names like
 * "Plaza de Armas" don't land on another continent. Override with GEOCODE_COUNTRY_CODES.
 */
const DEFAULT_COUNTRY_CODES = 'us,mx';

export function geocodeCountryCodes(): string {
  const raw = process.env.GEOCODE_COUNTRY_CODES?.trim().toLowerCase();
  const codes = (raw || DEFAULT_COUNTRY_CODES).split(',').map((c) => c.trim()).filter((c) => /^[a-z]{2}$/.test(c));
  return codes.join(',');
}

export function nominatimUserAgent(): string {
  const contact = process.env.NOMINATIM_CONTACT_EMAIL?.trim();
  return `kari-emi/1.0 (private places map; https://github.com/ehuerta6/kari-emi${contact ? `; ${contact}` : ''})`;
}

export type AddressLookup =
  | {
      status: 200;
      body:
        | { found: false }
        | { found: true; lat: number; lng: number; source: 'nominatim' | 'link'; displayName?: string };
    }
  | { status: 400 | 502; body: Record<string, unknown> };

const NUMBER_WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5',
  six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
};

/**
 * Nominatim often finds nothing when an address has a unit ("B101", "Ste 4", "#12") or a
 * spelled-out house number ("One Civic Center Plaza"). Returns a cleaned-up version to retry
 * with, or null when there's nothing to clean.
 */
export function simplifyAddressForRetry(address: string): string | null {
  let next = address.trim();
  const word = next.match(/^([A-Za-z]+)\b/);
  const digit = word ? NUMBER_WORDS[word[1].toLowerCase()] : undefined;
  if (word && digit) next = digit + next.slice(word[1].length);
  next = next
    // "Suite 200", "Ste. B", "Unit 4", "Apt 12", "Bldg C", "Room 3"
    .replace(/[\s,]+(?:suite|ste\.?|unit|apt\.?|apartment|bldg\.?|building|room|rm\.?|floor|fl\.?)\s*[\w-]+(?=\s*(?:,|$))/gi, '')
    // "#12" anywhere before a comma
    .replace(/[\s,]*#\s*[\w-]+(?=\s*(?:,|$))/g, '')
    // a bare unit like "B101" or "A-2" right before a comma (needs a letter, so "Route 66" stays)
    .replace(/\s+[A-Za-z]{1,2}-?\d+[A-Za-z]?(?=\s*,)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
  return next !== address.trim() ? next : null;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Looks up one address on Nominatim (with one retry using a simplified address when needed,
 * spaced more than a second apart). Shared by the API route and the local-demo dev server.
 */
export async function lookupAddress(rawAddress: string): Promise<AddressLookup> {
  const address = rawAddress.trim();
  if (address.length < 3 || address.length > MAX_ADDRESS_LENGTH) {
    return { status: 400, body: { error: 'Send an address between 3 and 300 characters.' } };
  }
  if (isShortMapLink(address)) return resolveShortMapLink(address);
  if (/^https?:\/\//i.test(address)) {
    const coords = parseCoordinatesFromMapLink(address);
    return coords
      ? { status: 200, body: { found: true, ...coords, source: 'link' } }
      : { status: 200, body: { found: false } };
  }
  const first = await searchNominatim(address);
  const retry = simplifyAddressForRetry(address);
  if (first.status !== 200 || first.body.found || !retry) return first;
  await wait(1100);
  return searchNominatim(retry);
}

const SHORT_LINK_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl', 'g.co']);
const GOOGLE_MAPS_HOST = /^(?:www\.|maps\.)?google\.[a-z.]+$/i;

export function isShortMapLink(value: string): boolean {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || !SHORT_LINK_HOSTS.has(url.hostname)) return false;
    return url.hostname === 'maps.app.goo.gl' || url.pathname.startsWith('/maps');
  } catch {
    return false;
  }
}

/** Pulls the place text out of `/maps/place/<name, address>/...` when a link has no coordinates. */
export function placeTextFromMapLink(link: string): string | null {
  const match = link.match(/\/maps\/place\/([^/@?]+)/);
  if (!match) return null;
  try {
    const text = decodeURIComponent(match[1].replace(/\+/g, ' ')).trim();
    return text.length >= 3 ? text : null;
  } catch {
    return null;
  }
}

/**
 * Follows a short Google Maps link (maps.app.goo.gl) to the full URL without loading the page,
 * then reads the pin from it. Only Google hosts are followed.
 */
async function resolveShortMapLink(link: string): Promise<AddressLookup> {
  let current = link.trim();
  try {
    for (let hop = 0; hop < 4; hop += 1) {
      const coords = parseCoordinatesFromMapLink(current);
      if (coords && !isShortMapLink(current)) {
        return { status: 200, body: { found: true, ...coords, source: 'link' } };
      }
      const host = new URL(current).hostname;
      if (!SHORT_LINK_HOSTS.has(host) && !GOOGLE_MAPS_HOST.test(host)) break;
      const res = await fetch(current, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(5000) });
      const location = res.headers.get('location');
      if (!location || res.status < 300 || res.status >= 400) break;
      current = new URL(location, current).toString();
    }
  } catch {
    return { status: 502, body: { unavailable: true, error: 'Could not open that map link.' } };
  }
  const finalCoords = parseCoordinatesFromMapLink(current);
  if (finalCoords) return { status: 200, body: { found: true, ...finalCoords, source: 'link' } };
  const placeText = placeTextFromMapLink(current);
  return placeText ? searchNominatim(placeText) : { status: 200, body: { found: false } };
}

async function searchNominatim(address: string): Promise<AddressLookup> {
  const upstreamUrl = new URL(NOMINATIM_URL);
  upstreamUrl.searchParams.set('q', address);
  upstreamUrl.searchParams.set('format', 'jsonv2');
  upstreamUrl.searchParams.set('limit', '1');
  const countryCodes = geocodeCountryCodes();
  if (countryCodes) upstreamUrl.searchParams.set('countrycodes', countryCodes);
  const contact = process.env.NOMINATIM_CONTACT_EMAIL?.trim();
  if (contact) upstreamUrl.searchParams.set('email', contact);

  try {
    const upstream = await fetch(upstreamUrl.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': nominatimUserAgent() },
      signal: AbortSignal.timeout(6000),
    });
    if (!upstream.ok) {
      return { status: 502, body: { unavailable: true, error: `Geocoder returned ${upstream.status}` } };
    }
    const results = (await upstream.json()) as NominatimResult[];
    const first = Array.isArray(results) ? results[0] : undefined;
    const lat = Number(first?.lat);
    const lng = Number(first?.lon);
    if (!first || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { status: 200, body: { found: false } };
    }
    return { status: 200, body: { found: true, lat, lng, source: 'nominatim', displayName: first.display_name } };
  } catch {
    return { status: 502, body: { unavailable: true, error: 'Failed to reach the geocoder.' } };
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'private, no-store');
  const reply = (status: number, body: object) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    reply(405, { error: 'Method not allowed' });
    return;
  }

  const member = await verifyMember(req, 'Sign in to look up addresses.');
  if (!member.ok) {
    reply(member.status, member.body);
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  const result = await lookupAddress(url.searchParams.get('q') ?? '');
  reply(result.status, result.body);
}
