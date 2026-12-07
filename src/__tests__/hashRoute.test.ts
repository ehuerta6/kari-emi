import { describe, expect, it } from 'vitest';
import { buildHashRoute, parseHashRoute } from '../utils/hashRoute';

describe('hashRoute helpers', () => {
  it('parses standard top-level tabs and empty hashes', () => {
    expect(parseHashRoute('')).toEqual({ tab: 'home', subjectId: null });
    expect(parseHashRoute('#')).toEqual({ tab: 'home', subjectId: null });
    expect(parseHashRoute('#/')).toEqual({ tab: 'home', subjectId: null });
    expect(parseHashRoute('#/movies')).toEqual({ tab: 'movies', subjectId: null });
    expect(parseHashRoute('#/Movies/')).toEqual({ tab: 'movies', subjectId: null });
    expect(parseHashRoute('#/places')).toEqual({ tab: 'places', subjectId: null });
    expect(parseHashRoute('#/profiles')).toEqual({ tab: 'profiles', subjectId: null });
    expect(parseHashRoute('#/manage')).toEqual({ tab: 'manage', subjectId: null });
    expect(parseHashRoute('#/unknown-tab')).toEqual({ tab: 'home', subjectId: null });
  });

  it('parses place and movie detail routes, stripping trailing slashes and query params', () => {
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
  });

  it('handles malformed percent-encoding gracefully without throwing URIError', () => {
    expect(parseHashRoute('#/movies/100%')).toEqual({ tab: 'movies', subjectId: null });
    expect(parseHashRoute('#/places/%E0%A4%A')).toEqual({ tab: 'places', subjectId: null });
  });

  it('builds round-trippable hash routes', () => {
    expect(buildHashRoute('movies', null)).toBe('#/movies');
    expect(buildHashRoute('movies', 'sub 1')).toBe('#/movies/sub%201');
    expect(parseHashRoute(buildHashRoute('movies', 'sub 1'))).toEqual({
      tab: 'movies',
      subjectId: 'sub 1',
    });
    expect(buildHashRoute('home', 'ignored')).toBe('#/home');
  });
});
