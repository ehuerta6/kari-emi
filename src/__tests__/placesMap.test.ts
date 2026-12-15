import { describe, expect, it } from 'vitest';
import type { PlaceLocation, SubjectRecord } from '../types/domain';
import {
  carryCoordinates,
  isValidCoordinates,
  locationsNeedingGeocode,
  parseCoordinatesFromMapLink,
} from '../utils/coordinates';
import { buildPlaceMapPins, groupOverlapping, pinSetSignature, stackOffset, tintMatrix } from '../utils/placesMap';
import { buildPlacesHashRoute, getPlacesViewMode, parseHashRoute } from '../utils/hashRoute';

function place(id: string, locations: PlaceLocation[], extra: Partial<SubjectRecord> = {}): SubjectRecord {
  return {
    id,
    name: `Place ${id}`,
    kind: 'place',
    tagIds: [],
    locations,
    createdBy: 'kari',
    updatedBy: 'kari',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...extra,
  } as SubjectRecord;
}

describe('coordinate helpers', () => {
  it('validates coordinate ranges', () => {
    expect(isValidCoordinates(39.7, -104.9)).toBe(true);
    expect(isValidCoordinates(91, 0)).toBe(false);
    expect(isValidCoordinates(0, 181)).toBe(false);
    expect(isValidCoordinates(undefined, 1)).toBe(false);
    expect(isValidCoordinates(Number.NaN, 1)).toBe(false);
  });

  it('reads coordinates from pasted map links', () => {
    expect(
      parseCoordinatesFromMapLink('https://www.google.com/maps/place/Cafe/@39.7392,-104.9903,17z/data=x')
    ).toEqual({ lat: 39.7392, lng: -104.9903 });
    expect(
      parseCoordinatesFromMapLink(
        'https://www.google.com/maps/place/Cafe/@39.7,-104.9,17z/data=!3m1!4b1!4m6!3m5!8m2!3d39.7401!4d-104.9912'
      )
    ).toEqual({ lat: 39.7401, lng: -104.9912 });
    expect(parseCoordinatesFromMapLink('https://maps.google.com/?q=31.72,-106.43')).toEqual({
      lat: 31.72,
      lng: -106.43,
    });
    expect(
      parseCoordinatesFromMapLink('https://www.openstreetmap.org/?mlat=31.7&mlon=-106.4#map=17/31.7/-106.4')
    ).toEqual({ lat: 31.7, lng: -106.4 });
    expect(parseCoordinatesFromMapLink('https://maps.app.goo.gl/abc123')).toBeNull();
    expect(parseCoordinatesFromMapLink('123 Main St')).toBeNull();
  });

  it('keeps previous coordinates only while the address is unchanged', () => {
    const previous: PlaceLocation[] = [
      { id: 'a', address: '1 Main St', sortOrder: 0, lat: 1, lng: 2, geocodeSource: 'nominatim', geocodedAddress: '1 Main St' },
      { id: 'b', address: '2 Side St', sortOrder: 1, lat: 3, lng: 4, geocodeSource: 'nominatim', geocodedAddress: '2 Side St' },
    ];
    const next = carryCoordinates(
      [
        { id: 'a', label: 'Downtown', address: '1 Main St', sortOrder: 0 },
        { id: 'b', address: '99 New Ave', sortOrder: 1 },
        { id: 'c', address: 'https://www.google.com/maps/@10.5,20.25,15z', sortOrder: 2 },
      ],
      previous
    );
    expect(next[0]).toMatchObject({ label: 'Downtown', lat: 1, lng: 2, geocodeSource: 'nominatim' });
    expect(next[1].lat).toBeUndefined();
    expect(next[2]).toMatchObject({ lat: 10.5, lng: 20.25, geocodeSource: 'link' });
    expect(locationsNeedingGeocode(next).map((l) => l.id)).toEqual(['b']);
  });

  it('drops stale coordinates carried on a draft whose address changed', () => {
    const [loc] = carryCoordinates(
      [{ id: 'a', address: 'New address', sortOrder: 0, lat: 1, lng: 2, geocodedAddress: 'Old address' }],
      undefined
    );
    expect(loc.lat).toBeUndefined();
  });
});

describe('place map pins', () => {
  const tried = place('p1', [
    { id: 'l1', label: 'Downtown', address: '1 Main', sortOrder: 0, lat: 1, lng: 1 },
    { id: 'l2', label: 'Uptown', address: '2 Main', sortOrder: 1, lat: 2, lng: 2 },
  ]);
  const want = place('p2', [{ id: 'l3', address: '3 Main', sortOrder: 0, lat: 3, lng: 3 }], {
    tryStatus: 'want_to_try',
  });
  const unlocated = place('p3', [{ id: 'l4', address: '4 Main', sortOrder: 0 }]);
  const noAddress = place('p4', []);

  it('creates one pin per located branch and lists places still missing pins', () => {
    const { pins, unlocatedPlaces } = buildPlaceMapPins([tried, want, unlocated, noAddress]);
    expect(pins.map((p) => p.key)).toEqual(['p1:l1', 'p1:l2', 'p2:l3']);
    expect(pins.find((p) => p.placeId === 'p2')?.wantToTry).toBe(true);
    expect(unlocatedPlaces.map((p) => p.id)).toEqual(['p3']);
  });

  it('limits pins to the active area', () => {
    const { pins } = buildPlaceMapPins([tried, want], 'uptown');
    expect(pins.map((p) => p.key)).toEqual(['p1:l2']);
  });

  it('finds pins that overlap on screen so they can be fanned out', () => {
    const groups = groupOverlapping([
      { x: 100, y: 100 },
      { x: 104, y: 103 },
      { x: 300, y: 300 },
      { x: 116, y: 104 },
    ]);
    expect(groups).toEqual([[0, 1, 3], [2]]);
    const offsets = [0, 1, 2].map((i) => stackOffset(i, 3));
    expect(new Set(offsets.map((o) => o.join(','))).size).toBe(3);
    expect(stackOffset(0, 1)).toEqual([0, 0]);
  });

  it('has an order-independent signature', () => {
    const { pins } = buildPlaceMapPins([tried, want]);
    expect(pinSetSignature(pins)).toBe(pinSetSignature([...pins].reverse()));
  });
});

describe('map tint', () => {
  const apply = (values: string, input: number[]) => {
    const m = values.trim().split(/\s+/).map(Number);
    return [0, 1, 2].map((row) => m[row * 5] * input[0] + m[row * 5 + 1] * input[1] + m[row * 5 + 2] * input[2] + m[row * 5 + 4]);
  };

  it('turns white map land into the palette color in light mode', () => {
    expect(apply(tintMatrix('light', [0.96, 0.94, 0.9]), [1, 1, 1])).toEqual([0.96, 0.94, 0.9]);
    expect(apply(tintMatrix('light', [0.96, 0.94, 0.9]), [0.5, 0.5, 0.5])).toEqual([0.48, 0.47, 0.45]);
  });

  it('turns black map land into the palette color in dark mode', () => {
    const out = apply(tintMatrix('dark', [0.1, 0.08, 0.09]), [0, 0, 0]);
    expect(out.map((v) => Math.round(v * 100) / 100)).toEqual([0.1, 0.08, 0.09]);
    expect(apply(tintMatrix('dark', [0.1, 0.08, 0.09]), [1, 1, 1]).map((v) => Math.round(v * 100) / 100)).toEqual([1, 1, 1]);
  });
});

describe('places view route', () => {
  it('reads and builds the map view without changing place routing', () => {
    expect(getPlacesViewMode('#/places?view=map')).toBe('map');
    expect(getPlacesViewMode('#/places')).toBe('list');
    expect(getPlacesViewMode('#/places/sub-1?view=map')).toBe('list');
    expect(getPlacesViewMode('#/movies?view=map')).toBe('list');
    expect(buildPlacesHashRoute('map')).toBe('#/places?view=map');
    expect(buildPlacesHashRoute('list')).toBe('#/places');
    expect(parseHashRoute('#/places?view=map')).toEqual({ tab: 'places', subjectId: null });
  });
});
