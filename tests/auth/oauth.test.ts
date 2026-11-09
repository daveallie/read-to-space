import { createHash } from 'node:crypto';
import { describe, expect, test, vi } from 'vitest';
import { buildAuthorizeUrl, createPkce, exchangeCode, refreshTokens } from '@/lib/auth/oauth';

const base64url = (b: Buffer) => b.toString('base64url');
const sha256 = (s: string) => createHash('sha256').update(s).digest();

test('PKCE challenge is S256 of verifier', async () => {
  const { verifier, challenge } = await createPkce();
  expect(challenge).toBe(base64url(sha256(verifier)));
  expect(verifier.length).toBeGreaterThanOrEqual(43);
});

test('authorize URL carries the right params', () => {
  const u = new URL(buildAuthorizeUrl({ clientId: 'c', redirectUri: 'https://x/cb', state: 's', challenge: 'h' }));
  expect(u.origin + u.pathname).toBe('https://hardcover.app/oauth2/authorize');
  expect(Object.fromEntries(u.searchParams)).toMatchObject({
    response_type: 'code',
    client_id: 'c',
    redirect_uri: 'https://x/cb',
    state: 's',
    code_challenge: 'h',
    code_challenge_method: 'S256',
    scope: 'read:me read:library read:catalog',
  });
});

describe('token endpoint', () => {
  const env = { HARDCOVER_CLIENT_ID: 'cid', HARDCOVER_CLIENT_SECRET: 'sec', APP_URL: 'https://app.test' };
  const okFetch = () =>
    vi.fn(async () => Response.json({ access_token: 'hc_at_1', refresh_token: 'hc_rt_1', expires_in: 604800 }));

  test('exchangeCode posts form with code, verifier, redirect_uri and client credentials', async () => {
    vi.stubEnv('HARDCOVER_CLIENT_ID', env.HARDCOVER_CLIENT_ID);
    vi.stubEnv('HARDCOVER_CLIENT_SECRET', env.HARDCOVER_CLIENT_SECRET);
    vi.stubEnv('APP_URL', env.APP_URL);
    const fetchImpl = okFetch();
    const before = Date.now();
    const t = await exchangeCode('the-code', 'the-verifier', fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.hardcover.app/oauth2/token');
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(headers.get('authorization')).toBe(`Basic ${Buffer.from('cid:sec').toString('base64')}`);
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      code_verifier: 'the-verifier',
      redirect_uri: 'https://app.test/api/auth/callback',
    });
    expect(t.accessToken).toBe('hc_at_1');
    expect(t.refreshToken).toBe('hc_rt_1');
    expect(t.expiresAt).toBeGreaterThanOrEqual(before + 604800_000);
    vi.unstubAllEnvs();
  });

  test('refreshTokens posts refresh_token grant', async () => {
    vi.stubEnv('HARDCOVER_CLIENT_ID', env.HARDCOVER_CLIENT_ID);
    vi.stubEnv('HARDCOVER_CLIENT_SECRET', env.HARDCOVER_CLIENT_SECRET);
    const fetchImpl = okFetch();
    await refreshTokens('hc_rt_0', fetchImpl);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'hc_rt_0',
    });
    vi.unstubAllEnvs();
  });

  test('invalid_grant maps to unauthorized, other failures to upstream', async () => {
    const bad = vi.fn(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(refreshTokens('x', bad)).rejects.toMatchObject({ name: 'HardcoverError', kind: 'unauthorized' });
    const down = vi.fn(async () => new Response('oops', { status: 503 }));
    await expect(refreshTokens('x', down)).rejects.toMatchObject({ name: 'HardcoverError', kind: 'upstream' });
  });
});
