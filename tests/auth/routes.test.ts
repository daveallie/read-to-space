import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const fakeSession = (data: Record<string, unknown>) => ({ ...data, save: vi.fn(async () => {}), destroy: vi.fn() });
const sessions = vi.hoisted(() => ({ flow: {} as Record<string, unknown>, main: {} as Record<string, unknown> }));

vi.mock('@/lib/auth/session', () => ({
  getOAuthFlow: async () => sessions.flow,
  getSession: async () => sessions.main,
}));

const { GET: callback } = await import('@/app/api/auth/callback/route');
const { POST: logout } = await import('@/app/api/auth/logout/route');

const APP = 'https://app.test';

beforeEach(() => {
  vi.stubEnv('APP_URL', APP);
  vi.stubEnv('HARDCOVER_CLIENT_ID', 'cid');
  vi.stubEnv('HARDCOVER_CLIENT_SECRET', 'sec');
  sessions.flow = fakeSession({ verifier: 'v', state: 'good' });
  sessions.main = fakeSession({ accessToken: 'at', refreshToken: 'rt', expiresAt: 1 });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/auth/callback', () => {
  const call = (query: string) => callback(new NextRequest(`${APP}/api/auth/callback?${query}`));

  test('state mismatch → 400 and no token exchange', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await call('code=c&state=bad&iss=https%3A%2F%2Fapi.hardcover.app');
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(sessions.flow.destroy).toHaveBeenCalled();
  });

  test('wrong iss → 400', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await call('code=c&state=good&iss=https%3A%2F%2Fevil.example');
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('error param redirects to /?login=denied without touching the session', async () => {
    const res = await call('error=access_denied&state=good');
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get('location')).toBe(`${APP}/?login=denied`);
    expect(sessions.main.save).not.toHaveBeenCalled();
    expect(sessions.main.destroy).not.toHaveBeenCalled();
  });

  test('success saves tokens and redirects to /stack flagged as a fresh login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ access_token: 'at2', refresh_token: 'rt2', expires_in: 3600 })),
    );
    const res = await call('code=c&state=good&iss=https%3A%2F%2Fapi.hardcover.app');
    expect(res.headers.get('location')).toBe(`${APP}/stack?signedin`);
    expect(sessions.main.refreshToken).toBe('rt2');
    expect(sessions.main.save).toHaveBeenCalled();
  });
});

describe('POST /api/auth/logout', () => {
  const post = (origin?: string) =>
    logout(new Request(`${APP}/api/auth/logout`, { method: 'POST', headers: origin ? { origin } : {} }));

  test('cross-origin or missing Origin → 403, session kept', async () => {
    expect((await post('https://evil.example')).status).toBe(403);
    expect((await post()).status).toBe(403);
    expect(sessions.main.destroy).not.toHaveBeenCalled();
  });

  test('revokes the refresh token, destroys the session, 204', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const res = await post(APP);
    expect(res.status).toBe(204);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.hardcover.app/oauth2/revoke');
    expect(new URLSearchParams(String(init.body)).get('token')).toBe('rt');
    expect(sessions.main.destroy).toHaveBeenCalled();
  });

  test('revoke failure still destroys the session and returns 204', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network down'); }));
    const res = await post(APP);
    expect(res.status).toBe(204);
    expect(sessions.main.destroy).toHaveBeenCalled();
  });

  test('missing or invalid APP_URL → 500 JSON, session untouched', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    for (const value of ['', 'not a url']) {
      vi.stubEnv('APP_URL', value);
      const res = await post(APP);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'misconfigured' });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(sessions.main.destroy).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
