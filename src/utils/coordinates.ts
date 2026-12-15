import type { PlaceLocation } from '../types/domain';

export interface Coordinates {
  lat: number;
  lng: number;
}

export function isValidCoordinates(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function hasCoordinates(loc: Pick<PlaceLocation, 'lat' | 'lng'>): loc is PlaceLocation & Coordinates {
  return isValidCoordinates(loc.lat, loc.lng);
}

/**
 * Reads coordinates straight out of a pasted Google Maps / OpenStreetMap link, e.g.
 * `https://www.google.com/maps/place/Foo/@39.7392,-104.9903,17z` or `...?q=39.7,-104.9`.
 * Short links (maps.app.goo.gl) can't be resolved without a request, so they return null.
 */
export function parseCoordinatesFromMapLink(value: string): Coordinates | null {
  const text = value.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // Google place data (most precise)
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/, // Google viewport
    /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
    /[?&]mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/i, // openstreetmap.org
    /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/, // openstreetmap.org
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (isValidCoordinates(lat, lng)) return { lat, lng };
    }
  }
  return null;
}

/**
 * Decides which coordinates a location should carry when it is saved:
 * - coordinates already on the draft for this exact address are kept;
 * - otherwise previous coordinates for the same id + same address are reused;
 * - otherwise coordinates are read from a pasted map link, if any;
 * - otherwise the location is left without coordinates (to be geocoded after saving).
 */
export function carryCoordinates(
  next: PlaceLocation[],
  previous: PlaceLocation[] | undefined
): PlaceLocation[] {
  const previousById = new Map((previous ?? []).map((loc) => [loc.id, loc]));
  return next.map((loc) => {
    const base: PlaceLocation = {
      id: loc.id,
      label: loc.label,
      address: loc.address,
      sortOrder: loc.sortOrder,
    };
    if (hasCoordinates(loc) && (loc.geocodedAddress ?? loc.address) === loc.address) {
      return { ...base, lat: loc.lat, lng: loc.lng, geocodeSource: loc.geocodeSource, geocodedAddress: loc.address };
    }
    const prev = previousById.get(loc.id);
    if (prev && hasCoordinates(prev) && prev.address === loc.address) {
      return {
        ...base,
        lat: prev.lat,
        lng: prev.lng,
        geocodeSource: prev.geocodeSource,
        geocodedAddress: prev.geocodedAddress ?? prev.address,
      };
    }
    const fromLink = parseCoordinatesFromMapLink(loc.address);
    if (fromLink) {
      return { ...base, ...fromLink, geocodeSource: 'link', geocodedAddress: loc.address };
    }
    return base;
  });
}

/** Locations that still need a geocoder lookup (no coordinates, not a map link). */
export function locationsNeedingGeocode(locations: PlaceLocation[]): PlaceLocation[] {
  return locations.filter((loc) => !hasCoordinates(loc) && loc.address.trim().length >= 3);
}
