import { expect, test, vi } from 'vitest';
import { getAccessToken, REFRESH_GRACE_MS, type TokenSession } from '@/lib/auth/token';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const env = { NODE_ENV: 'production', HARDCOVER_CLIENT_ID: 'cid', HARDCOVER_CLIENT_SECRET: 'sec' };

function session(data: Partial<TokenSession> = {}): TokenSession {
  return { ...data, save: vi.fn(async () => {}), destroy: vi.fn() };
}

function tokenFetch(body: object, status = 200) {
  return vi.fn(async () => Response.json(body, { status }));
}

test('fresh token is returned without refresh', async () => {
  const s = session({ accessToken: 'at', refreshToken: 'rt', expiresAt: NOW + 72 * HOUR });
  const fetchImpl = tokenFetch({});
  await expect(getAccessToken(s, { fetchImpl, now: () => NOW, env })).resolves.toBe('at');
  expect(fetchImpl).not.toHaveBeenCalled();
  expect(s.save).not.toHaveBeenCalled();
});

test('near-expiry token refreshes once and saves the rotated pair', async () => {
  const s = session({ accessToken: 'at', refreshToken: 'rt', expiresAt: NOW + 2 * HOUR });
  const fetchImpl = tokenFetch({ access_token: 'at2', refresh_token: 'rt2', expires_in: 604800 });
  await expect(getAccessToken(s, { fetchImpl, now: () => NOW, env })).resolves.toBe('at2');
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(s.accessToken).toBe('at2');
  expect(s.refreshToken).toBe('rt2');
  expect(s.expiresAt).toBe(NOW + 604800_000);
  expect(s.save).toHaveBeenCalledTimes(1);
});

test('two concurrent calls share one refresh', async () => {
  const s = session({ accessToken: 'at', refreshToken: 'rt-shared', expiresAt: NOW - HOUR });
  let resolve!: (r: Response) => void;
  const fetchImpl = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
  const both = Promise.all([
    getAccessToken(s, { fetchImpl, now: () => NOW, env }),
    getAccessToken(s, { fetchImpl, now: () => NOW, env }),
  ]);
  await Promise.resolve();
  resolve(Response.json({ access_token: 'at2', refresh_token: 'rt2', expires_in: 604800 }));
  await expect(both).resolves.toEqual(['at2', 'at2']);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

test('a late request with the old refresh token gets the rotated pair within the grace period', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const fetchImpl = tokenFetch({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 604800 });
    const deps = { fetchImpl, now: () => NOW, env };
    await getAccessToken(session({ accessToken: 'at', refreshToken: 'rt-late', expiresAt: NOW }), deps);

    vi.advanceTimersByTime(REFRESH_GRACE_MS - 1000);
    const late = session({ accessToken: 'at', refreshToken: 'rt-late', expiresAt: NOW });
    await expect(getAccessToken(late, deps)).resolves.toBe('at-new');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(late).toMatchObject({ accessToken: 'at-new', refreshToken: 'rt-new', expiresAt: NOW + 604800_000 });
    expect(late.save).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    await getAccessToken(session({ accessToken: 'at', refreshToken: 'rt-late', expiresAt: NOW }), deps);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

test('a failed refresh is not cached', async () => {
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce(new Response('down', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ access_token: 'at2', refresh_token: 'rt2', expires_in: 604800 }));
  const deps = { fetchImpl, now: () => NOW, env };
  await expect(getAccessToken(session({ refreshToken: 'rt-retry', expiresAt: NOW }), deps)).rejects.toMatchObject({
    kind: 'upstream',
  });
  await expect(getAccessToken(session({ refreshToken: 'rt-retry', expiresAt: NOW }), deps)).resolves.toBe('at2');
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

test('upstream refresh failure falls back to a still-valid access token', async () => {
  const s = session({ accessToken: 'at-valid', refreshToken: 'rt-503b', expiresAt: NOW + HOUR });
  const fetchImpl = vi.fn(async () => new Response('down', { status: 503 }));
  await expect(getAccessToken(s, { fetchImpl, now: () => NOW, env })).resolves.toBe('at-valid');
  expect(s.destroy).not.toHaveBeenCalled();
  expect(s.save).not.toHaveBeenCalled();
});

test('invalid_grant destroys the session and throws unauthorized', async () => {
  const s = session({ accessToken: 'at', refreshToken: 'rt-bad', expiresAt: NOW });
  const fetchImpl = tokenFetch({ error: 'invalid_grant' }, 400);
  await expect(getAccessToken(s, { fetchImpl, now: () => NOW, env })).rejects.toMatchObject({
    name: 'HardcoverError',
    kind: 'unauthorized',
  });
  expect(s.destroy).toHaveBeenCalled();
  expect(s.save).not.toHaveBeenCalled();
});

test('upstream refresh failure keeps the session', async () => {
  const s = session({ accessToken: 'at', refreshToken: 'rt-503', expiresAt: NOW });
  const fetchImpl = vi.fn(async () => new Response('down', { status: 503 }));
  await expect(getAccessToken(s, { fetchImpl, now: () => NOW, env })).rejects.toMatchObject({ kind: 'upstream' });
  expect(s.destroy).not.toHaveBeenCalled();
});

test('no tokens destroys the session and throws unauthorized', async () => {
  const s = session();
  await expect(getAccessToken(s, { fetchImpl: tokenFetch({}), now: () => NOW, env })).rejects.toMatchObject({
    kind: 'unauthorized',
  });
  expect(s.destroy).toHaveBeenCalled();
});

test('dev token only in development', async () => {
  const deps = { fetchImpl: tokenFetch({}), now: () => NOW };
  await expect(
    getAccessToken(session(), { ...deps, env: { NODE_ENV: 'production', HARDCOVER_DEV_TOKEN: 'dev' } }),
  ).rejects.toMatchObject({ kind: 'unauthorized' });
  await expect(
    getAccessToken(session(), { ...deps, env: { NODE_ENV: 'development', HARDCOVER_DEV_TOKEN: 'dev' } }),
  ).resolves.toBe('dev');
  const s = session({ accessToken: 'real', refreshToken: 'rt', expiresAt: NOW + 72 * HOUR });
  await expect(
    getAccessToken(s, { ...deps, env: { NODE_ENV: 'development', HARDCOVER_DEV_TOKEN: 'dev' } }),
  ).resolves.toBe('real');
});
