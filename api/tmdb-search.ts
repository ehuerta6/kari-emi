import type { IncomingMessage, ServerResponse } from 'node:http';

interface TmdbMultiResult {
  id: number;
  media_type: 'movie' | 'tv' | 'person' | string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
}

interface TmdbSearchPayload {
  results?: TmdbMultiResult[];
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const host = req.headers.host ?? 'localhost';
  const url = new URL(req.url ?? '/', `https://${host}`);
  const query = (url.searchParams.get('q') ?? '').trim();

  if (query.length < 2) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ results: [] }));
    return;
  }

  const readToken = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();

  if (!readToken && !apiKey) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ results: [], unavailable: true, error: 'TMDB is not configured on the server.' }));
    return;
  }

  const tmdbUrl = new URL('https://api.themoviedb.org/3/search/multi');
  tmdbUrl.searchParams.set('query', query);
  tmdbUrl.searchParams.set('include_adult', 'false');
  tmdbUrl.searchParams.set('language', 'en-US');
  tmdbUrl.searchParams.set('page', '1');
  if (!readToken && apiKey) {
    tmdbUrl.searchParams.set('api_key', apiKey);
  }

  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (readToken) {
      headers.Authorization = `Bearer ${readToken}`;
    }

    const upstream = await fetch(tmdbUrl.toString(), { headers });
    if (!upstream.ok) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ results: [], unavailable: true, error: `TMDB returned ${upstream.status}` }));
      return;
    }

    const data = (await upstream.json()) as TmdbSearchPayload;
    const results = (data.results ?? [])
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .slice(0, 8)
      .map((item) => {
        const rawDate = item.media_type === 'movie' ? item.release_date : item.first_air_date;
        const parsedYear = rawDate && rawDate.length >= 4 ? Number(rawDate.slice(0, 4)) : undefined;
        return {
          tmdbId: item.id,
          mediaType: item.media_type as 'movie' | 'tv',
          title: (item.media_type === 'movie' ? item.title : item.name) ?? 'Untitled',
          releaseYear: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined,
          posterPath: item.poster_path ?? undefined,
          overview: item.overview?.trim() || undefined,
        };
      });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.end(JSON.stringify({ results }));
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ results: [], unavailable: true, error: 'Failed to reach TMDB.' }));
  }
}
