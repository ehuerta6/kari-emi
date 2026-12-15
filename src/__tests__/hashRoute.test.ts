import { describe, expect, it } from 'vitest';
import {
  buildHashRoute,
  buildSubjectHashRoute,
  getSubjectTab,
  parseHashRoute,
} from '../utils/hashRoute';

describe('hashRoute helpers', () => {
  it('parses standard top-level tabs and empty hashes', () => {
    expect(parseHashRoute('')).toEqual({ tab: 'home', subjectId: null });
    expect(parseHashRoute('#')).toEqual({ tab: 'home', subjectId: null });
    expect(parseHashRoute('#/')).toEqual({ tab: 'home', subjectId: null });
    expect(parseHashRoute('#/movies')).toEqual({ tab: 'movies', subjectId: null });
    expect(parseHashRoute('#/Movies/')).toEqual({ tab: 'movies', subjectId: null });
    expect(parseHashRoute('#/places')).toEqual({ tab: 'places', subjectId: null });
    expect(parseHashRoute('#/album')).toEqual({ tab: 'photos', subjectId: null });
    expect(parseHashRoute('#/photos')).toEqual({ tab: 'photos', subjectId: null });
    expect(buildHashRoute('photos', null)).toBe('#/album');
    expect(parseHashRoute('#/reviews')).toEqual({ tab: 'reviews', subjectId: null });
    expect(parseHashRoute('#/profiles')).toEqual({ tab: 'profiles', subjectId: null });
    expect(parseHashRoute('#/manage')).toEqual({ tab: 'manage', subjectId: null });
    expect(parseHashRoute('#/unknown-tab')).toEqual({ tab: 'home', subjectId: null });
  });

  it('parses place, movie, menu-item, and item detail routes', () => {
    expect(parseHashRoute('#/movies/sub-123')).toEqual({ tab: 'movies', subjectId: 'sub-123' });
    expect(parseHashRoute('#/movies/sub-123/')).toEqual({ tab: 'movies', subjectId: 'sub-123' });
    expect(parseHashRoute('#/movies/sub-123?ref=share')).toEqual({
      tab: 'movies',
      subjectId: 'sub-123',
    });
    expect(parseHashRoute('#/places/cafe%20luna')).toEqual({
      tab: 'places',
      subjectId: 'cafe luna',
    });
    expect(parseHashRoute('#/menu-items/sub-panecitos')).toEqual({
      tab: 'reviews',
      subjectId: 'sub-panecitos',
    });
    expect(parseHashRoute('#/items/sub-other')).toEqual({
      tab: 'reviews',
      subjectId: 'sub-other',
    });
  });

  it('handles malformed percent-encoding gracefully without throwing URIError', () => {
    expect(parseHashRoute('#/movies/100%')).toEqual({ tab: 'movies', subjectId: null });
    expect(parseHashRoute('#/places/%E0%A4%A')).toEqual({ tab: 'places', subjectId: null });
    expect(parseHashRoute('#/menu-items/%E0%A4%A')).toEqual({ tab: 'reviews', subjectId: null });
  });

  it('builds round-trippable hash routes and entity-specific subject routes', () => {
    expect(buildHashRoute('movies', null)).toBe('#/movies');
    expect(buildHashRoute('movies', 'sub 1')).toBe('#/movies/sub%201');
    expect(parseHashRoute(buildHashRoute('movies', 'sub 1'))).toEqual({
      tab: 'movies',
      subjectId: 'sub 1',
    });
    expect(buildHashRoute('home', 'ignored')).toBe('#/home');

    expect(getSubjectTab('place', false)).toBe('places');
    expect(getSubjectTab('movie', true)).toBe('movies');
    expect(getSubjectTab('menu_item', false)).toBe('reviews');
    expect(getSubjectTab('other', false)).toBe('reviews');

    expect(buildSubjectHashRoute('sub-1', 'place', false)).toBe('#/places/sub-1');
    expect(buildSubjectHashRoute('sub-2', 'movie', true)).toBe('#/movies/sub-2');
    expect(buildSubjectHashRoute('sub-3', 'menu_item', false)).toBe('#/menu-items/sub-3');
    expect(buildSubjectHashRoute('sub-4', 'other', false)).toBe('#/items/sub-4');
  });
});
