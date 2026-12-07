import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';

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

  const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) {
    reply(401, { error: 'Sign in to search TMDB.' });
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
  const supabaseKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseKey) {
    reply(503, { unavailable: true, error: 'Membership verification is unavailable.' });
    return;
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      reply(401, { error: 'Sign in to search TMDB.' });
      return;
    }

    const { data: member, error: memberError } = await supabase
      .from('members')
      .select('id')
      .eq('auth_user_id', user.id)
      .in('id', ['kari', 'emi'])
      .maybeSingle();
    if (memberError) {
      reply(503, { unavailable: true, error: 'Membership verification is unavailable.' });
      return;
    }
    if (!member) {
      reply(403, { error: 'This search is only available to Kari and Emi.' });
      return;
    }
  } catch {
    reply(503, { unavailable: true, error: 'Membership verification is unavailable.' });
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  const query = (url.searchParams.get('q') ?? '').trim();

  if (query.length < 2) {
    reply(200, { results: [] });
    return;
  }

  const readToken = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();

  if (!readToken && !apiKey) {
    reply(503, { results: [], unavailable: true, error: 'TMDB is not configured on the server.' });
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

    const upstream = await fetch(tmdbUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) {
      reply(502, { results: [], unavailable: true, error: `TMDB returned ${upstream.status}` });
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

    reply(200, { results });
  } catch {
    reply(502, { results: [], unavailable: true, error: 'Failed to reach TMDB.' });
  }
}
