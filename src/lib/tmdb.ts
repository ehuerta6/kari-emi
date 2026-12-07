import type { TmdbMediaType } from '../types/domain';
import { supabase } from './supabase';

export interface TmdbSearchMatch {
  tmdbId: number;
  mediaType: TmdbMediaType;
  title: string;
  releaseYear?: number;
  posterPath?: string;
  overview?: string;
}

export interface TmdbSearchResponse {
  results: TmdbSearchMatch[];
  unavailable?: boolean;
}

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export function getTmdbPosterUrl(
  posterPath?: string,
  size: 'w92' | 'w154' | 'w185' | 'w342' = 'w185'
): string | null {
  if (!posterPath) return null;
  const clean = posterPath.startsWith('/') ? posterPath : `/${posterPath}`;
  return `${TMDB_IMAGE_BASE}/${size}${clean}`;
}

export function formatTitleWithYear(title: string, releaseYear?: number): string {
  return releaseYear ? `${title} (${releaseYear})` : title;
}

export async function searchTmdbTitles(
  query: string,
  signal?: AbortSignal
): Promise<TmdbSearchResponse> {
  const clean = query.trim();
  if (clean.length < 2) return { results: [] };

  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (supabase) {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session) return { results: [], unavailable: true };
      headers.Authorization = `Bearer ${session.access_token}`;
    }

    const res = await fetch(`/api/tmdb-search?q=${encodeURIComponent(clean)}`, {
      method: 'GET',
      headers,
      signal,
    });
    if (!res.ok) {
      return { results: [], unavailable: true };
    }
    const payload = (await res.json()) as TmdbSearchResponse;
    return {
      results: Array.isArray(payload.results) ? payload.results : [],
      unavailable: Boolean(payload.unavailable),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { results: [], unavailable: true };
  }
}
