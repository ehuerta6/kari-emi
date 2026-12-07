import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/tmdb-search';

const AUTH_USER_ID = '01111111-1111-4111-8111-111111111111';
const SESSION_TOKEN = 'test-session-token';
const TMDB_TOKEN = 'test-upstream-token';

async function search(authorization?: string) {
  const headers = new Headers();
  let body: string | undefined;
  const req = {
    method: 'GET',
    url: '/api/tmdb-search?q=Movie',
    headers: { authorization },
  } as IncomingMessage;
  const res = {
    statusCode: 200,
    setHeader: (name: string, value: string) => headers.set(name, value),
    end: (payload: string) => {
      body = payload;
    },
  };
  await handler(req, res as unknown as ServerResponse);
  return { status: res.statusCode, headers, body: JSON.parse(body ?? 'null') };
}

function mockServices(memberId?: 'kari' | 'emi', validSession = true) {
  const request = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input.toString());
    const authorization = new Headers(init?.headers).get('Authorization');
    if (url.pathname === '/auth/v1/user') {
      expect(authorization).toBe(`Bearer ${SESSION_TOKEN}`);
      return validSession
        ? Response.json({ id: AUTH_USER_ID, aud: 'authenticated' })
        : Response.json({ message: 'Invalid session' }, { status: 401 });
    }
    if (url.pathname === '/rest/v1/members') {
      expect(authorization).toBe(`Bearer ${SESSION_TOKEN}`);
      expect(url.searchParams.get('auth_user_id')).toBe(`eq.${AUTH_USER_ID}`);
      return Response.json(memberId ? [{ id: memberId }] : []);
    }
    if (url.hostname === 'api.themoviedb.org') {
      expect(authorization).toBe(`Bearer ${TMDB_TOKEN}`);
      return Response.json({ results: [{ id: 123, media_type: 'movie', title: 'Movie' }] });
    }
    throw new Error('Unexpected test request');
  });
  vi.stubGlobal('fetch', request);
  return request;
}

describe('TMDB search authorization', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.example');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    vi.stubEnv('TMDB_READ_ACCESS_TOKEN', TMDB_TOKEN);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('requires a token before calling either service', async () => {
    const request = mockServices();
    expect((await search()).status).toBe(401);
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects an invalid session before checking membership or calling TMDB', async () => {
    const request = mockServices(undefined, false);
    expect((await search(`Bearer ${SESSION_TOKEN}`)).status).toBe(401);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects a signed-in account without membership before calling TMDB', async () => {
    const request = mockServices();
    expect((await search(`Bearer ${SESSION_TOKEN}`)).status).toBe(403);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each(['kari', 'emi'] as const)('allows %s and marks the response private', async (member) => {
    const request = mockServices(member);
    const response = await search(`Bearer ${SESSION_TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.body).toEqual({
      results: [{ tmdbId: 123, mediaType: 'movie', title: 'Movie' }],
    });
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('passes an abort signal and returns 502 unavailable on upstream timeout', async () => {
    const request = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(input.toString());
      if (url.pathname === '/auth/v1/user') {
        return Response.json({ id: AUTH_USER_ID, aud: 'authenticated' });
      }
      if (url.pathname === '/rest/v1/members') {
        return Response.json([{ id: 'kari' }]);
      }
      if (url.hostname === 'api.themoviedb.org') {
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      }
      throw new Error('Unexpected test request');
    });
    vi.stubGlobal('fetch', request);

    const response = await search(`Bearer ${SESSION_TOKEN}`);
    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      results: [],
      unavailable: true,
      error: 'Failed to reach TMDB.',
    });
  });
});
