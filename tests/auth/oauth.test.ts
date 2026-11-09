import { createHash } from 'node:crypto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildAuthorizeUrl, createPkce, exchangeCode, refreshTokens, requireEnv, revokeToken } from '@/lib/auth/oauth';

const base64url = (b: Buffer) => b.toString('base64url');
const sha256 = (s: string) => createHash('sha256').update(s).digest();

afterEach(() => {
  vi.unstubAllEnvs();
});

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

test('requireEnv throws a clear error for missing config', () => {
  expect(() => requireEnv('APP_URL', {})).toThrow('Missing required environment variable APP_URL');
  expect(requireEnv('APP_URL', { APP_URL: 'https://a' })).toBe('https://a');
});

describe('token endpoint', () => {
  const env = { HARDCOVER_CLIENT_ID: 'cid', HARDCOVER_CLIENT_SECRET: 'sec', APP_URL: 'https://app.test' };
  const basic = `Basic ${Buffer.from('cid:sec').toString('base64')}`;
  const okFetch = () =>
    vi.fn<typeof fetch>(async () =>
      Response.json({ access_token: 'hc_at_1', refresh_token: 'hc_rt_1', expires_in: 604800 }),
    );

  test('exchangeCode posts form with code, verifier, redirect_uri and Basic client auth (from process.env)', async () => {
    vi.stubEnv('HARDCOVER_CLIENT_ID', env.HARDCOVER_CLIENT_ID);
    vi.stubEnv('HARDCOVER_CLIENT_SECRET', env.HARDCOVER_CLIENT_SECRET);
    vi.stubEnv('APP_URL', env.APP_URL);
    const fetchImpl = okFetch();
    const t = await exchangeCode('the-code', 'the-verifier', fetchImpl, { now: () => 1000 });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.hardcover.app/oauth2/token');
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(headers.get('authorization')).toBe(basic);
    expect(headers.get('user-agent')).toBe('ReadToSpace/1.0');
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      code_verifier: 'the-verifier',
      redirect_uri: 'https://app.test/api/auth/callback',
    });
    expect(t).toEqual({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 1000 + 604800_000 });
  });

  test('refreshTokens posts refresh_token grant', async () => {
    const fetchImpl = okFetch();
    await refreshTokens('hc_rt_0', fetchImpl, { env });
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'hc_rt_0',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  test('missing client credentials fail loudly', async () => {
    await expect(refreshTokens('x', okFetch(), { env: {} })).rejects.toThrow('HARDCOVER_CLIENT_ID');
  });

  test('invalid_grant maps to unauthorized, other failures to upstream', async () => {
    const bad = vi.fn(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(refreshTokens('x', bad, { env })).rejects.toMatchObject({ name: 'HardcoverError', kind: 'unauthorized' });
    const down = vi.fn(async () => new Response('oops', { status: 503 }));
    await expect(refreshTokens('x', down, { env })).rejects.toMatchObject({ name: 'HardcoverError', kind: 'upstream' });
  });

  test('revokeToken posts the refresh token with Basic client auth', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
    await revokeToken('hc_rt_9', fetchImpl, env);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.hardcover.app/oauth2/revoke');
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(headers.get('authorization')).toBe(basic);
    expect(headers.get('user-agent')).toBe('ReadToSpace/1.0');
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      token: 'hc_rt_9',
      token_type_hint: 'refresh_token',
    });
  });
});
