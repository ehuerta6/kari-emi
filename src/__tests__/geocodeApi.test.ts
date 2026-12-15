import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { isShortMapLink, placeTextFromMapLink, simplifyAddressForRetry } from '../../api/geocode';

const AUTH_USER_ID = '01111111-1111-4111-8111-111111111111';
const SESSION_TOKEN = 'test-session-token';

async function lookup(query: string, authorization?: string) {
  let body: string | undefined;
  const headers = new Headers();
  const req = {
    method: 'GET',
    url: `/api/geocode?q=${encodeURIComponent(query)}`,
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

function mockServices(nominatim: () => Response | Promise<Response>, memberId: 'kari' | 'emi' | null = 'kari') {
  const request = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input.toString());
    if (url.pathname === '/auth/v1/user') return Response.json({ id: AUTH_USER_ID, aud: 'authenticated' });
    if (url.pathname === '/rest/v1/members') return Response.json(memberId ? [{ id: memberId }] : []);
    if (url.hostname === 'nominatim.openstreetmap.org') {
      expect(new Headers(init?.headers).get('User-Agent')).toMatch(/^kari-emi\//);
      expect(url.searchParams.get('limit')).toBe('1');
      expect(url.searchParams.get('countrycodes')).toBe('us,mx');
      return nominatim();
    }
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal('fetch', request);
  return request;
}

describe('geocode API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.example');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('requires a session before contacting the geocoder', async () => {
    const request = mockServices(() => Response.json([]));
    expect((await lookup('1 Main St')).status).toBe(401);
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects accounts that are not Kari or Emi', async () => {
    const request = mockServices(() => Response.json([]), null);
    expect((await lookup('1 Main St', `Bearer ${SESSION_TOKEN}`)).status).toBe(403);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('returns coordinates for a found address', async () => {
    mockServices(() => Response.json([{ lat: '39.7392', lon: '-104.9903', display_name: 'Denver' }]));
    const response = await lookup('1 Main St', `Bearer ${SESSION_TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.body).toMatchObject({ found: true, lat: 39.7392, lng: -104.9903, source: 'nominatim' });
  });

  it('reports not found without failing', async () => {
    mockServices(() => Response.json([]));
    expect((await lookup('nowhere at all', `Bearer ${SESSION_TOKEN}`)).body).toEqual({ found: false });
  });

  it('rejects too-short queries without calling the geocoder', async () => {
    const request = mockServices(() => Response.json([]));
    expect((await lookup('a', `Bearer ${SESSION_TOKEN}`)).status).toBe(400);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('simplifies units and spelled-out house numbers for the retry', () => {
    expect(simplifyAddressForRetry('One Civic Center Plaza, El Paso, TX 79901')).toBe(
      '1 Civic Center Plaza, El Paso, TX 79901'
    );
    expect(simplifyAddressForRetry('6450 N Desert Blvd B101, El Paso, TX 79912')).toBe(
      '6450 N Desert Blvd, El Paso, TX 79912'
    );
    expect(simplifyAddressForRetry('100 Main St Suite 200, Denver, CO')).toBe('100 Main St, Denver, CO');
    expect(simplifyAddressForRetry('100 Main St, Ste. B, Denver, CO')).toBe('100 Main St, Denver, CO');
    expect(simplifyAddressForRetry('100 Main St #12, Denver, CO')).toBe('100 Main St, Denver, CO');
    expect(simplifyAddressForRetry('500 Route 66, Tucumcari, NM')).toBeNull();
    expect(simplifyAddressForRetry('Civic Center Plaza')).toBeNull();
    expect(simplifyAddressForRetry('100 Main St, El Paso, TX 79901')).toBeNull();
  });

  it('retries once with a numeric house number when the first lookup finds nothing', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const queries: string[] = [];
    const request = mockServices(() => Response.json([]));
    request.mockImplementation(async (input) => {
      const url = new URL(input.toString());
      if (url.pathname === '/auth/v1/user') return Response.json({ id: AUTH_USER_ID, aud: 'authenticated' });
      if (url.pathname === '/rest/v1/members') return Response.json([{ id: 'kari' }]);
      queries.push(url.searchParams.get('q') ?? '');
      return Response.json(queries.length === 1 ? [] : [{ lat: '31.76', lon: '-106.49' }]);
    });
    const pending = lookup('One Civic Center Plaza, El Paso, TX 79901', `Bearer ${SESSION_TOKEN}`);
    await vi.advanceTimersByTimeAsync(1100);
    const response = await pending;
    vi.useRealTimers();
    expect(queries).toEqual([
      'One Civic Center Plaza, El Paso, TX 79901',
      '1 Civic Center Plaza, El Paso, TX 79901',
    ]);
    expect(response.body).toMatchObject({ found: true, lat: 31.76, lng: -106.49 });
  });

  it('recognizes short Google Maps links and reads place text', () => {
    expect(isShortMapLink('https://maps.app.goo.gl/F6GDNNwHhDm1EFM27')).toBe(true);
    expect(isShortMapLink('https://goo.gl/maps/abc')).toBe(true);
    expect(isShortMapLink('https://goo.gl/other')).toBe(false);
    expect(isShortMapLink('https://example.com/maps')).toBe(false);
    expect(placeTextFromMapLink('https://www.google.com/maps/place/Cin%C3%A9polis+Misiones/data=!4m2')).toBe(
      'Cinépolis Misiones'
    );
  });

  it('follows a short Google Maps link to the place pin without calling the geocoder', async () => {
    const visited: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        const url = new URL(input.toString());
        if (url.pathname === '/auth/v1/user') return Response.json({ id: AUTH_USER_ID, aud: 'authenticated' });
        if (url.pathname === '/rest/v1/members') return Response.json([{ id: 'emi' }]);
        visited.push(url.hostname);
        if (url.hostname === 'maps.app.goo.gl') {
          return new Response(null, {
            status: 302,
            headers: {
              location:
                'https://www.google.com/maps/place/Cin%C3%A9polis+Misiones/@31.7055831,-106.4273705,14z/data=!4m7!3m6!1s0x0:0x0!8m2!3d31.6868326!4d-106.4108054',
            },
          });
        }
        throw new Error(`Unexpected request ${url}`);
      })
    );
    const response = await lookup('https://maps.app.goo.gl/F6GDNNwHhDm1EFM27', `Bearer ${SESSION_TOKEN}`);
    expect(visited).toEqual(['maps.app.goo.gl']);
    expect(response.body).toMatchObject({ found: true, lat: 31.6868326, lng: -106.4108054, source: 'link' });
  });

  it('returns 502 when the geocoder fails', async () => {
    mockServices(() => new Response('busy', { status: 503 }));
    const response = await lookup('1 Main St', `Bearer ${SESSION_TOKEN}`);
    expect(response.status).toBe(502);
    expect(response.body.unavailable).toBe(true);
  });
});
