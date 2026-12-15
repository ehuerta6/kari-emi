import type { SubjectRecord } from '../types/domain';
import { hasCoordinates } from './coordinates';
import { getPlaceLocations } from './subjects';

export interface PlaceMapPin {
  /** Unique per location: `${placeId}:${locationId}` */
  key: string;
  placeId: string;
  locationId: string;
  name: string;
  areaLabel?: string;
  address: string;
  lat: number;
  lng: number;
  wantToTry: boolean;
}

export interface PlaceMapPinsResult {
  pins: PlaceMapPin[];
  /** Places with at least one address but no located pin among the shown locations. */
  unlocatedPlaces: SubjectRecord[];
}

/**
 * One pin per located place location. When an area is active, only that area's
 * branches get pins, so the map matches the area chip.
 */
export function buildPlaceMapPins(
  places: SubjectRecord[],
  activeAreaKey: string | null = null
): PlaceMapPinsResult {
  const pins: PlaceMapPin[] = [];
  const unlocatedPlaces: SubjectRecord[] = [];

  for (const place of places) {
    const locations = getPlaceLocations(place).filter(
      (loc) => !activeAreaKey || loc.label?.trim().toLowerCase() === activeAreaKey
    );
    let placed = 0;
    for (const loc of locations) {
      if (!hasCoordinates(loc)) continue;
      placed += 1;
      pins.push({
        key: `${place.id}:${loc.id}`,
        placeId: place.id,
        locationId: loc.id,
        name: place.name,
        areaLabel: loc.label?.trim() || undefined,
        address: loc.address,
        lat: loc.lat,
        lng: loc.lng as number,
        wantToTry: place.tryStatus === 'want_to_try',
      });
    }
    if (placed === 0 && locations.some((loc) => loc.address.trim().length > 0)) {
      unlocatedPlaces.push(place);
    }
  }

  return { pins, unlocatedPlaces };
}

/**
 * Groups screen points that sit within `threshold` px of each other (directly or through a
 * neighbour), so overlapping pins can be fanned out. Returns groups of indexes, in input order.
 */
export function groupOverlapping(points: Array<{ x: number; y: number }>, threshold = 18): number[][] {
  const parent = points.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < threshold) {
        parent[find(j)] = find(i);
      }
    }
  }
  const groups = new Map<number, number[]>();
  points.forEach((_, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });
  return [...groups.values()];
}

/**
 * Screen offset (px) for a pin in an overlapping group: the group is spread on a small circle,
 * so each one stays tappable at every zoom level.
 */
export function stackOffset(stackIndex: number, stackSize: number): [number, number] {
  if (stackSize <= 1) return [0, 0];
  const radius = stackSize <= 3 ? 16 : 20;
  const angle = (2 * Math.PI * stackIndex) / stackSize - Math.PI / 2;
  return [Math.round(radius * Math.cos(angle)), Math.round(radius * Math.sin(angle))];
}

/** Stable signature so the map only re-fits its view when the set of pins changes. */
export function pinSetSignature(pins: PlaceMapPin[]): string {
  return pins
    .map((pin) => pin.key)
    .sort()
    .join('|');
}

/**
 * SVG color matrix that tints the grayscale CARTO images toward the palette's page color:
 * light theme multiplies (white land becomes the page color, gray streets a deeper shade),
 * dark theme screens (black land becomes the page color, light streets stay light).
 */
export function tintMatrix(theme: 'light' | 'dark', color: [number, number, number]): string {
  const [r, g, b] = color.map((c) => Math.round(c * 1000) / 1000);
  if (theme === 'light') return `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`;
  return `${1 - r} 0 0 0 ${r}  0 ${1 - g} 0 0 ${g}  0 0 ${1 - b} 0 ${b}  0 0 0 1 0`;
}
