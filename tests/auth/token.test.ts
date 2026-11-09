import { expect, test, vi } from 'vitest';
import { getAccessToken, type TokenSession } from '@/lib/auth/token';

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

test('settled refresh is not reused for a later call with the same token', async () => {
  const fetchImpl = tokenFetch({ access_token: 'at2', refresh_token: 'rt2', expires_in: 1 });
  const deps = { fetchImpl, now: () => NOW, env };
  await getAccessToken(session({ refreshToken: 'rt-again', expiresAt: NOW }), deps);
  await getAccessToken(session({ refreshToken: 'rt-again', expiresAt: NOW }), deps);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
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
